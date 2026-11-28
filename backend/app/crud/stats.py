from datetime import date, datetime, time, timedelta, timezone
from sqlalchemy import select, func, case, distinct, cast, String
from app.models.activity import StudyActivity as Activity
from app.models.word import Word
from app.models.topic import Topic


def _local_day(ts):
    return ts.replace(tzinfo=timezone.utc).astimezone().date()


def get_daily_stats(db, course_id):
    day = func.date(Activity.occurred_at, 'localtime')
    identity = Activity.kind + ':' + func.coalesce(Activity.entry_uid, 'event:' + cast(Activity.id, String))
    rows = db.execute(select(day,
        func.count(distinct(case((Activity.mode == 'learn', identity)))),
        func.count(distinct(case((Activity.mode == 'review', identity)))),
        func.count(case((Activity.kind == 'practice', 1))))
        .where(Activity.course_id == course_id).group_by(day).order_by(day)).all()
    by_day = {date.fromisoformat(d): (learned, reviewed, practiced) for d, learned, reviewed, practiced in rows}
    today = date.today()
    current = min(by_day, default=today)
    result = []
    while current <= today:
        learned, reviewed, practiced = by_day.get(current, (0, 0, 0))
        result.append(dict(day=current, learned=learned, reviewed=reviewed, practiced=practiced))
        current += timedelta(days=1)
    return result


def get_daily_activity(db, course_id, day):
    start = datetime.combine(day, time.min).astimezone().astimezone(timezone.utc).replace(tzinfo=None)
    end = datetime.combine(day + timedelta(days=1), time.min).astimezone().astimezone(timezone.utc).replace(tzinfo=None)
    events = list(db.scalars(select(Activity).where(Activity.course_id == course_id,
        Activity.occurred_at >= start, Activity.occurred_at < end)))
    result = {'day': day}
    for kind, model, suffix in (('word', Word, 'words'), ('topic', Topic, 'topics')):
        for mode, prefix in (('learn', 'learned'), ('review', 'reviewed')):
            matching = [event for event in events if event.kind == kind and event.mode == mode]
            ids = {event.entry_uid for event in matching}
            result[f'{prefix}_{suffix}'] = list(db.scalars(select(model).where(model.course_id == course_id, model.uid.in_(ids))))
            entry_ids = {entry.uid: entry.id for entry in result[f'{prefix}_{suffix}']}
            times = {}
            for event in matching:
                entry_id = entry_ids.get(event.entry_uid)
                if entry_id is not None:
                    occurred_at = event.occurred_at.replace(tzinfo=timezone.utc)
                    times[entry_id] = max(times.get(entry_id, occurred_at), occurred_at)
            result[f'{prefix}_{kind}_times'] = times
    result['practice_modes'] = [event.mode for event in events if event.kind == 'practice']
    return result
