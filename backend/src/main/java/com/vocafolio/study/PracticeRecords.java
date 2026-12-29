package com.vocafolio.study;

import java.sql.Timestamp;

import com.vocafolio.account.UserCalendar;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Counts a finished practice, such as a reading, in the statistics. Practice changes no entry's
 * status or review date. There is no endpoint for this; only the practice modules may call it.
 */
@Service
public class PracticeRecords {

	/** What was practised; stored in upper case, sent to the browser in lower case. */
	public enum Mode {
		READING, LISTENING, WRITING, CHAT, SPEAKING, SHADOWING, PRONUNCIATION
	}

	private final UserCalendar calendar;

	private final JdbcClient jdbc;

	PracticeRecords(UserCalendar calendar, JdbcClient jdbc) {
		this.calendar = calendar;
		this.jdbc = jdbc;
	}

	/**
	 * Runs in the caller's transaction, so the practice and its record are saved together.
	 * @param eventKey names the practice; recording it twice counts it once
	 * @return false, and changes nothing, if this practice was already recorded
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public boolean record(Long userId, Long notebookId, String eventKey, Mode mode) {
		UserCalendar.Moment now = calendar.now(userId);
		return jdbc.sql("""
				insert into practice_records (event_key, notebook_id, mode, study_day, occurred_at)
				values (:eventKey, :notebookId, :mode, :day, :instant)
				on conflict (event_key) do nothing""")
			.param("eventKey", eventKey)
			.param("notebookId", notebookId)
			.param("mode", mode.name())
			.param("day", now.day())
			.param("instant", Timestamp.from(now.instant()))
			.update() == 1;
	}

}
