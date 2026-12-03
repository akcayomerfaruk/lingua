import asyncio
import logging
from contextlib import suppress
import os
from pathlib import Path
from contextlib import asynccontextmanager
import re

from dotenv import load_dotenv
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Ortam degiskenlerini yukle (GEMINI_API_KEY vb.). Once repo kokundeki .env
# (backend/ ustunde), sonra backend/.env — ikisi de opsiyonel.
_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(_ROOT / ".env")
load_dotenv(_ROOT / "backend" / ".env")

from app import models  # noqa: E402,F401 -- modelleri Base.metadata'ya kaydeder
from app.database import Base, engine, ensure_schema  # noqa: E402
from app.routers import labels, languages, learning_sessions, review_sessions, stats, topics, words  # noqa: E402
from app.routers import practice, topic_study, learning_path
from app.routers import reading, maintenance
from app.crud.practice import PracticeError
from app.services.practice_ai import AIUnavailable
from app.services.ai_observability import configure_console_timestamps, event, request_id
from uuid import uuid4
from fastapi.responses import JSONResponse
from app.dependencies import active_course

@asynccontextmanager
async def lifespan(application):
    configure_console_timestamps()
    application.state.write_condition = asyncio.Condition()
    application.state.active_writes = 0
    if application.state.initialize_db:
        from app.services.backups import prepare_startup
        from app.services.study import backfill
        from app.database import SessionLocal
        from app.services.backups import finish_startup, rollback_startup
        prepare_startup(engine)
        try:
            Base.metadata.create_all(bind=engine)
            ensure_schema()
            with SessionLocal() as db:
                backfill(db)
                db.commit()
            finish_startup(engine)
        except Exception:
            rollback_startup(engine)
            raise
    async def maintenance_loop():
        from app.services.backups import periodic_snapshot
        from app.database import SessionLocal
        from app.models.activity import CompletionReceipt
        from sqlalchemy import delete
        from datetime import datetime, timedelta, timezone
        while True:
            await asyncio.sleep(3600)
            if application.state.restore_pending:
                continue
            def maintain():
                with SessionLocal() as db:
                    db.execute(delete(CompletionReceipt).where(CompletionReceipt.completed_at < datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=1)))
                    db.commit()
                periodic_snapshot(engine)
            try:
                await asyncio.to_thread(maintain)
            except Exception:
                logging.getLogger(__name__).exception('Periodic backup failed')
    async def deletion_loop():
        from app.database import SessionLocal
        from app.crud.course import finalize_deletions
        while True:
            async with application.state.write_condition:
                paused = application.state.restore_pending or application.state.active_writes > 0
                if not paused:
                    application.state.active_writes += 1
            if paused:
                await asyncio.sleep(1)
                continue
            try:
                def finalize():
                    with SessionLocal() as db:
                        finalize_deletions(db)
                await asyncio.to_thread(finalize)
            except Exception:
                logging.getLogger(__name__).exception('Notebook deletion cleanup failed')
            finally:
                async with application.state.write_condition:
                    application.state.active_writes -= 1
                    application.state.write_condition.notify_all()
            await asyncio.sleep(1)
    task = asyncio.create_task(maintenance_loop()) if application.state.initialize_db else None
    deletion_task = asyncio.create_task(deletion_loop()) if application.state.initialize_db else None
    try:
        yield
    finally:
        if deletion_task:
            deletion_task.cancel()
            with suppress(asyncio.CancelledError):
                await deletion_task
        if task:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task


def create_app(*, initialize_db=True, legacy_study=False):
    configure_console_timestamps()
    app = FastAPI(title="Lingua API", version="0.2.0", lifespan=lifespan,
                  dependencies=[Depends(active_course)])
    app.state.initialize_db = initialize_db
    app.state.legacy_study = legacy_study
    app.state.restore_pending = False
    app.state.active_writes = 0
    app.state.write_condition = asyncio.Condition()

    @app.middleware('http')
    async def ai_log_context(request, call_next):
        token = request_id.set(uuid4().hex[:12])
        try:
            return await call_next(request)
        finally:
            request_id.reset(token)


    @app.middleware('http')
    async def write_contract(request, call_next):
        if not app.state.legacy_study and request.method != 'OPTIONS' and re.search(r'/(learning-sessions|review-sessions|topic-study)(/|$)|/words/\d+/review$', request.url.path):
            return JSONResponse(status_code=410, content={'detail': {'code': 'legacy_study_retired'}})
        if request.method in ('GET', 'HEAD', 'OPTIONS'):
            return await call_next(request)
        # CORS limits response visibility; it does not prevent simple POSTs.
        origin = request.headers.get('origin')
        if origin is not None and origin not in allow_origins:
            return JSONResponse(status_code=403, content={'detail': {'code': 'untrusted_origin'}})
        restoring = request.url.path == '/settings/restore'
        async with app.state.write_condition:
            if app.state.restore_pending:
                return JSONResponse(status_code=409, content={'detail': {'code': 'restore_pending'}})
            if restoring:
                app.state.restore_pending = True
                try:
                    await app.state.write_condition.wait_for(lambda: app.state.active_writes == 0)
                except BaseException:
                    app.state.restore_pending = False
                    raise
            else:
                app.state.active_writes += 1
        try:
            response = await call_next(request)
            if restoring and response.status_code >= 400:
                app.state.restore_pending = False
            return response
        except BaseException:
            if restoring:
                app.state.restore_pending = False
            raise
        finally:
            if not restoring:
                async with app.state.write_condition:
                    app.state.active_writes -= 1
                    app.state.write_condition.notify_all()



    # CORS: frontend (Vite/CRA) lokal gelistirme sunucularindan API'ye erisebilsin.
    # Virgulle ayrilmis liste olarak env ile gecersiz kilinabilir.
    _default_origins = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"
    allow_origins = [origin.strip() for origin in os.getenv("LINGUA_CORS_ORIGINS", _default_origins).split(",") if origin.strip() and origin.strip() != '*']

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allow_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(languages.router)
    app.include_router(topics.router)
    app.include_router(words.router)
    app.include_router(learning_sessions.router)
    app.include_router(review_sessions.router)
    app.include_router(labels.router)
    app.include_router(stats.router)
    app.include_router(practice.router)
    app.include_router(topic_study.router)
    app.include_router(learning_path.router)
    app.include_router(reading.router)
    app.include_router(maintenance.router)


    @app.exception_handler(PracticeError)
    async def practice_error(request, exc):
        detail = {'code': exc.code, 'message': exc.code}
        if exc.entry_id is not None:
            detail['entry_id'] = exc.entry_id
        return JSONResponse(status_code=exc.status, content={'detail': detail})


    @app.exception_handler(AIUnavailable)
    async def ai_error(request, exc):
        event('AI_ENDPOINT_FAILURE', warning=True, method=request.method,
              path=request.url.path, api_status=503, code=exc.code)
        return JSONResponse(status_code=503, content={'detail': {'code': exc.code, 'message': exc.code}})


    @app.get("/health")
    def health():
        return {"status": "ok"}
    return app


app = create_app()
