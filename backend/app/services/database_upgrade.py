"""Isolated staging-file migration entrypoint; no provider or web server startup."""
from app import models  # noqa: F401
from app.database import Base, engine, ensure_schema, SessionLocal
from app.services.study import backfill

if __name__ == '__main__':
    Base.metadata.create_all(engine)
    ensure_schema()
    with SessionLocal() as db:
        backfill(db)
        db.commit()
    engine.dispose()
