"""Verified SQLite snapshots; restore is staged for an exclusive next startup."""
from contextlib import closing
import json
import os
import secrets
import sqlite3
import logging
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from app.crud.practice import PracticeError

MAX_BYTES = 256 * 1024 * 1024


def database_path(engine):
    name = engine.url.database
    if not name or name == ':memory:':
        raise PracticeError('backup_unavailable', 409)
    return Path(name).resolve()


def folder(engine):
    path = database_path(engine).parent / 'backups'
    path.mkdir(exist_ok=True)
    return path


def inspect_backup(path, *, compatible=True, allow_upgrade=False):
    try:
        with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True)) as conn:
            conn.execute('PRAGMA trusted_schema=OFF')
            if conn.execute('PRAGMA integrity_check').fetchone()[0] != 'ok' or conn.execute('PRAGMA foreign_key_check').fetchone():
                raise ValueError()
            if conn.execute('PRAGMA user_version').fetchone()[0] > 2:
                raise ValueError()
            tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if compatible and not {'courses', 'languages', 'words', 'topics'}.issubset(tables):
                raise ValueError()
            if conn.execute("SELECT 1 FROM sqlite_master WHERE type IN ('trigger','view')").fetchone():
                raise ValueError()
            from app.database import Base
            for name in ((tables & Base.metadata.tables.keys()) if compatible else ()):
                columns = {row[1] for row in conn.execute(f'PRAGMA table_info({name})')}
                if not allow_upgrade and not {c.name for c in Base.metadata.tables[name].columns}.issubset(columns):
                    raise ValueError()
            return {name: conn.execute(f'SELECT COUNT(*) FROM {name}').fetchone()[0] if name in tables else 0
                    for name in ('courses', 'words', 'topics')}
    except (sqlite3.Error, ValueError):
        raise PracticeError('invalid_backup', 400) from None


def snapshot(engine, reason='manual'):
    source = database_path(engine)
    if not source.exists():
        raise PracticeError('backup_unavailable', 409)
    root = folder(engine)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%f')
    target = root / f'{reason}-{stamp}.sqlite3'
    with closing(sqlite3.connect(source.as_uri() + '?mode=ro', uri=True)) as src, closing(sqlite3.connect(target)) as dst:
        src.backup(dst)
    inspect_backup(target, compatible=False)
    # Automatic snapshots rotate; explicit user backups are never removed here.
    if reason == 'automatic':
        for old in sorted(root.glob('automatic-*.sqlite3'), reverse=True)[5:]:
            old.unlink()
    return target


def stage(engine, data):
    if not data or len(data) > MAX_BYTES or not data.startswith(b'SQLite format 3\x00'):
        raise PracticeError('invalid_backup', 400)
    root = folder(engine)
    token = secrets.token_hex(16)
    path = root / f'upload-{token}.sqlite3'
    path.write_bytes(data)
    try:
        inspect_backup(path, allow_upgrade=True)
        upgrade_copy(path)
        summary = inspect_backup(path)
    except Exception:
        path.unlink(missing_ok=True)
        raise
    # Bounded staging, never the queued restore or automatic/manual backups.
    for old in sorted(root.glob('upload-*.sqlite3'), key=lambda p: p.stat().st_mtime, reverse=True)[5:]:
        old.unlink()
    return {'token': token, **summary}


def queue_restore(engine, token):
    if len(token) != 32 or any(c not in '0123456789abcdef' for c in token):
        raise PracticeError('invalid_backup', 400)
    root = folder(engine)
    source = root / f'upload-{token}.sqlite3'
    if not source.is_file():
        raise PracticeError('invalid_backup', 400)
    inspect_backup(source)
    # Own stable file: staged upload rotation cannot remove the queued restore.
    with closing(sqlite3.connect(source)) as src, closing(sqlite3.connect(root / 'pending.sqlite3')) as dst:
        src.backup(dst)
    marker = root / 'pending.json.tmp'
    marker.write_text(json.dumps({'version': 2}), encoding='utf-8')
    os.replace(marker, root / 'pending.json')



def upgrade_copy(path):
    """Migrate only a staging file in a separate process, never the live database."""
    env = dict(os.environ, LINGUA_DATABASE_URL='sqlite:///' + path.as_posix())
    result = subprocess.run([sys.executable, '-m', 'app.services.database_upgrade'],
                            cwd=Path(__file__).resolve().parents[2], env=env,
                            capture_output=True, timeout=120)
    if result.returncode:
        raise PracticeError('invalid_backup', 400)


def copy_database(source, target):
    with closing(sqlite3.connect(source.as_uri() + '?mode=ro', uri=True)) as src, closing(sqlite3.connect(target)) as dst:
        src.backup(dst)


def rollback_startup(engine):
    if not engine.url.database or engine.url.database == ':memory:':
        return
    root = folder(engine)
    journal = root / 'restore-journal.json'
    if not journal.exists():
        return
    data = json.loads(journal.read_text(encoding='utf-8'))
    recovery = root / data['recovery']
    if recovery.parent != root or not recovery.is_file():
        raise PracticeError('invalid_backup', 400)
    engine.dispose()
    copy_database(recovery, database_path(engine))
    # Quarantine the failed request; do not retry it automatically on every launch.
    (root / 'pending.json').unlink(missing_ok=True)
    journal.unlink()


def finish_startup(engine):
    if not engine.url.database or engine.url.database == ':memory:':
        return
    root = database_path(engine).parent / 'backups'
    journal = root / 'restore-journal.json'
    if journal.exists():
        # Only commit recovery after schema initialization and backfill succeeded.
        (root / 'pending.json').unlink(missing_ok=True)
        journal.unlink()
        (root / 'pending.sqlite3').unlink(missing_ok=True)


def prepare_startup(engine):
    if not engine.url.database or engine.url.database == ':memory:':
        return
    target = database_path(engine)
    try:
        root = folder(engine)
    except OSError:
        logging.getLogger(__name__).exception('Backup directory unavailable; database startup continues')
        return
    rollback_startup(engine)  # A previous process may have stopped mid-restore.
    marker = root / 'pending.json'
    if marker.exists():
        source = root / 'pending.sqlite3'
        inspect_backup(source, allow_upgrade=True)
        upgrade_copy(source)
        inspect_backup(source)
        recovery = snapshot(engine, 'before-restore')
        journal = root / 'restore-journal.json.tmp'
        journal.write_text(json.dumps({'version': 2, 'recovery': recovery.name}), encoding='utf-8')
        os.replace(journal, root / 'restore-journal.json')
        engine.dispose()
        try:
            copy_database(source, target)
        except Exception:
            rollback_startup(engine)
            raise
    elif target.exists() and target.stat().st_size:
        try:
            periodic_snapshot(engine)
        except (OSError, sqlite3.Error, PracticeError):
            logging.getLogger(__name__).exception('Automatic backup failed; database startup continues')


def periodic_snapshot(engine):
    """At startup or during use, create at most one automatic snapshot per 24 hours."""
    root = folder(engine)
    latest = sorted(root.glob('automatic-*.sqlite3'), reverse=True)
    if not latest or datetime.now(timezone.utc).timestamp() - latest[0].stat().st_mtime >= 86400:
        snapshot(engine, 'automatic')
