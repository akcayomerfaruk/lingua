from app.models.activity import UserPreferences


def preferences(db):
    row = db.get(UserPreferences, 1)
    return {'record_practice_activity': bool(row and row.record_practice_activity)}


def save_preferences(db, enabled):
    row = db.get(UserPreferences, 1)
    if row is None:
        row = UserPreferences(id=1)
        db.add(row)
    row.record_practice_activity = enabled
    db.commit()
    return preferences(db)
