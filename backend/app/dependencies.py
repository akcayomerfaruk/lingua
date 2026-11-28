from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.crud.course import is_pending_deletion


def active_course(request: Request, db: Session = Depends(get_db)):
    """Keep a notebook scheduled for deletion inaccessible on all course routes."""
    cid = request.path_params.get('course_id')
    if cid is not None and is_pending_deletion(db, int(cid)):
        # Retrying the scheduling request must return the same undo token.
        if request.method == 'POST' and request.url.path.endswith('/deletion'):
            return
        raise HTTPException(status_code=404, detail='Course not found')
