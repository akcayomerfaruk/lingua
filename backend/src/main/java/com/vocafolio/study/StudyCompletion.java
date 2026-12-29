package com.vocafolio.study;

import java.sql.Timestamp;
import java.util.UUID;

import com.vocafolio.account.UserCalendar;
import com.vocafolio.entry.EntryProgress;
import com.vocafolio.notebook.NotebookAccess;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Finishes a lesson: the study record, the entry's status and its next review change together or
 * not at all. There is no endpoint for this; only the lesson flow may call it.
 */
@Service
public class StudyCompletion {

	private final NotebookAccess notebooks;

	private final EntryProgress entries;

	private final UserCalendar calendar;

	private final JdbcClient jdbc;

	StudyCompletion(NotebookAccess notebooks, EntryProgress entries, UserCalendar calendar, JdbcClient jdbc) {
		this.notebooks = notebooks;
		this.entries = entries;
		this.calendar = calendar;
		this.jdbc = jdbc;
	}

	/** Returns false, and changes nothing, if this lesson was already finished. */
	@Transactional
	public boolean finish(Long userId, FinishedLesson lesson) {
		notebooks.require(userId, lesson.notebookId());
		EntryProgress.Studied studied = entries.lock(lesson.notebookId(), lesson.kind(), lesson.entryId());
		// Read after the lock: a wait could have carried this request past midnight.
		UserCalendar.Moment now = calendar.now(userId);
		if (!record(lesson, studied.uid(), studied.review(), now)) {
			return false;
		}
		entries.advance(lesson.notebookId(), lesson.kind(), lesson.entryId(), now.day(), now.instant());
		return true;
	}

	private boolean record(FinishedLesson lesson, UUID uid, boolean review, UserCalendar.Moment now) {
		return jdbc.sql("""
				insert into study_records (event_key, notebook_id, entry_kind, entry_uid, mode, hints, mistakes,
				                           recall_correct, recall_attempts, study_day, occurred_at)
				values (:eventKey, :notebookId, :kind, :uid, :mode, :hints, :mistakes,
				        :recallCorrect, :recallAttempts, :day, :instant)
				on conflict (event_key) do nothing""")
			.param("eventKey", lesson.eventKey())
			.param("notebookId", lesson.notebookId())
			.param("kind", lesson.kind().name())
			.param("uid", uid)
			.param("mode", review ? "REVIEW" : "LEARN")
			.param("hints", lesson.hints())
			.param("mistakes", lesson.mistakes())
			.param("recallCorrect", lesson.recallCorrect())
			.param("recallAttempts", lesson.recallAttempts())
			.param("day", now.day())
			.param("instant", Timestamp.from(now.instant()))
			.update() == 1;
	}

}
