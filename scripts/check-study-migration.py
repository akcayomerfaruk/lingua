"""Read-only source backup; exercise migration twice on a disposable copy."""
import json
import os
from pathlib import Path
import sqlite3
import sys
from datetime import datetime

ROOT = Path(__file__).resolve().parents[1]
stamp = datetime.now().strftime('%Y%m%d-%H%M%S')
source_path = ROOT / 'backend/lingua.db'
backup_path = ROOT / f'backend/lingua.db.bak-study-{stamp}'
test_path = ROOT / f'backend/study-verification-{stamp}.db'
with sqlite3.connect(source_path.as_uri() + '?mode=ro', uri=True) as source:
    with sqlite3.connect(backup_path) as backup:
        source.backup(backup)
    with sqlite3.connect(test_path) as target:
        source.backup(target)
    tables = [r[0] for r in source.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
    original = {table: (list(source.execute(f'PRAGMA table_info("{table}")')), list(source.execute(f'SELECT * FROM "{table}" ORDER BY rowid'))) for table in tables}

os.environ['LINGUA_DATABASE_URL'] = 'sqlite:///' + test_path.as_posix()
sys.path.insert(0, str(ROOT / 'backend'))
from app.main import app  # noqa: E402,F401
from app.database import ensure_schema
ensure_schema()

with sqlite3.connect(test_path) as target:
    for table, (columns, old_rows) in original.items():
        names = [c[1] for c in columns]
        selected = ', '.join(f'"{name}"' for name in names)
        new_rows = list(target.execute(f'SELECT {selected} FROM "{table}" ORDER BY rowid'))
        expected = []
        for values in old_rows:
            row = dict(zip(names, values))
            if table == 'words' and row['learning_status'] == 'learned' and row['next_review_date']:
                row['learning_status'] = 'reviewing'
            if table == 'topics':
                row['status'] = {'not_started':'new', 'in_progress':'learning', 'done':'learned'}.get(row['status'], row['status'])
            expected.append(tuple(row[name] for name in names))
        assert new_rows == expected, f'Unexpected data change in {table}'
    assert target.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
    assert not target.execute('PRAGMA foreign_key_check').fetchall()
print(json.dumps({'backup':str(backup_path), 'verified_copy':str(test_path), 'tables_preserved':len(tables),
                  'rows_preserved':sum(len(rows) for _, rows in original.values()), 'migration_runs':2}))
