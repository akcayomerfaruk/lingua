"""Shared word/topic schedule. Intervals start on the actual successful day."""
from datetime import date, timedelta

INTERVALS = (1, 3, 7, 14, 30)


def advance(stage: int, today: date) -> tuple[int, date | None]:
    next_stage = min(stage + 1, len(INTERVALS))
    return next_stage, (today + timedelta(days=INTERVALS[next_stage])
                        if next_stage < len(INTERVALS) else None)
