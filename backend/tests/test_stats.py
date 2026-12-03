from conftest import native_meaning
from conftest import seed_word_status
from datetime import datetime, timezone, date
from test_study_program import update_row
from app.models.word import Word


def _today_local() -> str:
    return datetime.now().date().isoformat()


def test_daily_stats_counts_learned_and_unique_reviewed_words(client, language):
    lid = language["id"]
    client.post(f"/languages/{lid}/words", json={"term": "uno", "meanings": native_meaning(language)})
    w = client.post(f"/languages/{lid}/words", json={"term": "due", "meanings": native_meaning(language)}).json()
    # Yalniz ogrenilen kelime sayilir; ayni kelimenin iki tekrar olayi tek kelime sayilir.
    seed_word_status(client, lid, w["id"])
    update_row(Word, w["id"], next_review_date=date.today())
    client.post(f"/languages/{lid}/words/{w['id']}/review", json={"result": "known"})
    update_row(Word, w["id"], next_review_date=date.today())
    client.post(f"/languages/{lid}/words/{w['id']}/review", json={"result": "forgot"})

    from app.database import get_db
    from app.main import app
    from app.services.study import backfill
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    backfill(db); db.commit(); gen.close()
    series = client.get(f"/languages/{lid}/stats/daily").json()
    assert series  # bos degil
    today = next((d for d in series if d["day"] == _today_local()), None)
    assert today is not None
    assert "added" not in today
    assert today["learned"] == 1
    assert today["reviewed"] == 1


def test_daily_stats_empty_language(client, language):
    from app.database import get_db
    from app.main import app
    from app.services.study import backfill
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    backfill(db); db.commit(); gen.close()
    series = client.get(f"/languages/{language['id']}/stats/daily").json()
    # Aktivite yoksa bugunu sifirlarla doner (ya da bos) - kirilmamali
    assert isinstance(series, list)


def test_daily_stats_missing_language_404(client):
    assert client.get("/languages/999/stats/daily").status_code == 404
