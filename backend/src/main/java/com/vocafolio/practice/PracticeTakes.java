package com.vocafolio.practice;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import com.vocafolio.common.WavAudio;
import com.vocafolio.practice.SoundDrafts.Analysis;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.json.JsonMapper;

/** The learner's recordings. Callers have checked who the session belongs to. */
@Component
class PracticeTakes {

	private static final int MAX_TAKES = 5;

	private static final double SHORTEST = 0.4;

	private static final double LONGEST = 60.2;

	private static final double SILENCE = 0.001;

	private static final String COLUMNS = """
			id, client_id, segment, reference_id, seconds, silent, analysis, audio_hash, created_at""";

	record Take(long id, String clientId, String segment, String referenceId, Double seconds, boolean silent,
			Analysis analysis, String audioHash, Instant createdAt) {
	}

	record Recording(String mediaType, byte[] audio) {
	}

	private final JdbcClient jdbc;

	private final JsonMapper json;

	private final Clock clock;

	PracticeTakes(JdbcClient jdbc, JsonMapper json, Clock clock) {
		this.jdbc = jdbc;
		this.json = json;
		this.clock = clock;
	}

	/** Newest first. */
	List<Take> list(long rowId) {
		return jdbc.sql("select " + COLUMNS + " from practice_takes where session_id = ? order by id desc")
			.param(rowId)
			.query(this::take)
			.list();
	}

	Optional<Take> find(long rowId, long takeId) {
		return jdbc.sql("select " + COLUMNS + " from practice_takes where session_id = :id and id = :takeId")
			.param("id", rowId)
			.param("takeId", takeId)
			.query(this::take)
			.optional();
	}

	Optional<Recording> recording(long rowId, long takeId) {
		return jdbc.sql("select media_type, audio from practice_takes where session_id = :id and id = :takeId")
			.param("id", rowId)
			.param("takeId", takeId)
			.query((rs, number) -> new Recording(rs.getString(1), rs.getBytes(2)))
			.optional();
	}

	/** Stores a recording; the same one sent again changes nothing. */
	@Transactional
	void add(long rowId, String clientId, String segment, String referenceId, byte[] file) {
		requireActive(rowId);
		String hash = SoundRules.hash(file);
		List<Take> takes = list(rowId);
		Optional<Take> same = takes.stream().filter(take -> take.clientId().equals(clientId)).findFirst();
		if (same.isPresent()) {
			if (!same.get().audioHash().equals(hash) || !same.get().segment().equals(segment)) {
				throw PracticeErrors.stale();
			}
			return;
		}
		if (takes.size() >= MAX_TAKES) {
			throw PracticeErrors.recordingLimit();
		}
		WavAudio audio = read(file);
		jdbc.sql("""
				insert into practice_takes (session_id, client_id, segment, reference_id, media_type, audio,
				                            audio_hash, seconds, silent, created_at)
				values (:id, :clientId, :segment, :referenceId, 'audio/wav', :audio, :hash, :seconds, :silent, :now)""")
			.param("id", rowId)
			.param("clientId", clientId)
			.param("segment", segment)
			.param("referenceId", referenceId)
			.param("audio", audio.file())
			.param("hash", hash)
			.param("seconds", Math.round(audio.seconds() * 100) / 100.0)
			.param("silent", audio.loudness() < SILENCE)
			.param("now", Timestamp.from(clock.instant()))
			.update();
	}

	/** What the browser calls a recording is not trusted; its content must be sound of the allowed length. */
	private static WavAudio read(byte[] file) {
		WavAudio audio;
		try {
			audio = WavAudio.read(file);
		}
		catch (IllegalArgumentException ex) {
			throw PracticeErrors.invalidAudio();
		}
		if (audio.sampleRate() < 8000 || audio.sampleRate() > 48000 || audio.seconds() < SHORTEST
				|| audio.seconds() > LONGEST) {
			throw PracticeErrors.invalidAudio();
		}
		return audio;
	}

	@Transactional
	void review(long rowId, long takeId, Analysis analysis) {
		requireActive(rowId);
		int updated = jdbc.sql("""
				update practice_takes set analysis = cast(:analysis as jsonb) where session_id = :id and id = :takeId""")
			.param("analysis", json.writeValueAsString(analysis))
			.param("id", rowId)
			.param("takeId", takeId)
			.update();
		if (updated == 0) {
			throw PracticeErrors.notFound();
		}
	}

	@Transactional
	void remove(long rowId, long takeId) {
		requireActive(rowId);
		int removed = jdbc.sql("delete from practice_takes where session_id = :id and id = :takeId")
			.param("id", rowId)
			.param("takeId", takeId)
			.update();
		if (removed == 0) {
			throw PracticeErrors.notFound();
		}
	}

	@Transactional(propagation = Propagation.MANDATORY)
	void deleteAll(long rowId) {
		jdbc.sql("delete from practice_takes where session_id = ?").param(rowId).update();
	}

	/** Also makes other changes to the session wait, so its recordings can be counted. */
	private void requireActive(long rowId) {
		if (jdbc.sql("select 1 from practice_sessions where id = ? and status = 'ACTIVE' for update")
			.param(rowId)
			.query(Integer.class)
			.optional()
			.isEmpty()) {
			throw PracticeErrors.completed();
		}
	}

	private Take take(ResultSet rs, int number) throws SQLException {
		String analysis = rs.getString("analysis");
		return new Take(rs.getLong("id"), rs.getString("client_id"), rs.getString("segment"),
				rs.getString("reference_id"), rs.getObject("seconds", Double.class), rs.getBoolean("silent"),
				analysis == null ? null : json.readValue(analysis, Analysis.class), rs.getString("audio_hash"),
				rs.getTimestamp("created_at").toInstant());
	}

}
