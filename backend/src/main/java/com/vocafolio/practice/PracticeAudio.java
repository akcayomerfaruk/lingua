package com.vocafolio.practice;

import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** The reference audio of shadowing and pronunciation. Callers have checked who the session belongs to. */
@Component
class PracticeAudio {

	/** About seventeen minutes per session. */
	private static final int MAX_BYTES = 50_000_000;

	private final JdbcClient jdbc;

	PracticeAudio(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	List<String> segments(long rowId) {
		return jdbc.sql("select segment from practice_audio where session_id = ? order by segment")
			.param(rowId)
			.query(String.class)
			.list();
	}

	Optional<byte[]> find(long rowId, String segment) {
		return jdbc.sql("select audio from practice_audio where session_id = :id and segment = :segment")
			.param("id", rowId)
			.param("segment", segment)
			.query((rs, number) -> rs.getBytes(1))
			.optional();
	}

	/** Stores the audio unless the session was finished, left or already has one for the segment. */
	@Transactional
	void add(long rowId, String segment, byte[] audio) {
		boolean active = jdbc.sql("select 1 from practice_sessions where id = ? and status = 'ACTIVE' for update")
			.param(rowId)
			.query(Integer.class)
			.optional()
			.isPresent();
		if (!active) {
			throw PracticeErrors.completed();
		}
		long stored = jdbc.sql("select coalesce(sum(octet_length(audio)), 0) from practice_audio where session_id = ?")
			.param(rowId)
			.query(Long.class)
			.single();
		if (stored + audio.length > MAX_BYTES) {
			throw PracticeErrors.audioLimit();
		}
		jdbc.sql("""
				insert into practice_audio (session_id, segment, audio) values (:id, :segment, :audio)
				on conflict do nothing""")
			.param("id", rowId)
			.param("segment", segment)
			.param("audio", audio)
			.update();
	}

	@Transactional(propagation = Propagation.MANDATORY)
	void copy(long fromRowId, long toRowId) {
		jdbc.sql("""
				insert into practice_audio (session_id, segment, audio)
				select :to, segment, audio from practice_audio where session_id = :from""")
			.param("to", toRowId)
			.param("from", fromRowId)
			.update();
	}

	@Transactional(propagation = Propagation.MANDATORY)
	void delete(long rowId) {
		jdbc.sql("delete from practice_audio where session_id = ?").param(rowId).update();
	}

}
