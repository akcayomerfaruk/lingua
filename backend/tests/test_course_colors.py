import pytest
from sqlalchemy import create_engine, text


@pytest.mark.parametrize("cover_color", ["sand", "clay"])
def test_course_color_persists_across_reordering(client, language, cover_color):
    path = f"/languages/{language['id']}"
    assert client.get(path).json()['color'] == 'sage'
    assert client.patch(path, json={'color': 'blue'}).status_code == 422
    assert client.patch(path, json={'order_index': 99}).json()['color'] == 'sage'
    assert client.patch(path, json={'color': 'purple'}).status_code == 422
    assert client.get(path).json()['color'] == 'sage'
    created = client.post('/languages', json={
        'target': {'code': 'es', 'name': 'Spanish'},
        'native': {'code': 'tr', 'name': 'Turkish'}, 'color': cover_color,
    })
    assert created.status_code == 201
    created_path = f"/languages/{created.json()['id']}"
    assert created.json()['color'] == cover_color
    assert client.patch(created_path, json={'order_index': 52}).json()['color'] == cover_color
    assert client.get(created_path).json()['color'] == cover_color


def test_color_migration_preserves_visual_order_and_is_idempotent(monkeypatch):
    import app.database as database
    engine = create_engine('sqlite://')
    monkeypatch.setattr(database, 'engine', engine)
    with engine.begin() as conn:
        conn.execute(text('CREATE TABLE courses (id INTEGER PRIMARY KEY, order_index INTEGER)'))
        conn.execute(text('INSERT INTO courses VALUES (9,0),(2,0),(5,8),(3,9)'))
    database._ensure_course_colors()
    with engine.begin() as conn:
        assert list(conn.execute(text('SELECT id,color FROM courses ORDER BY order_index,id'))) == [
            (2,'sage'), (9,'sand'), (5,'blue'), (3,'sage')]
        conn.execute(text("UPDATE courses SET color='blue', order_index=50 WHERE id=2"))
    database._ensure_course_colors()
    with engine.connect() as conn:
        assert conn.execute(text('SELECT color FROM courses WHERE id=2')).scalar() == 'blue'
    engine.dispose()
