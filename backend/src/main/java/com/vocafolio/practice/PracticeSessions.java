package com.vocafolio.practice;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.study.PracticeRecords;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.json.JsonMapper;

/**
 * Stores the sessions. Writing, chat and speaking save themselves: they are in the history from
 * the first thing the learner writes or says, finished or not, and one that stays untouched is
 * deleted after a day.
 * <p>
 * A sound practice is temporary. It is known by a negative id and is gone when it is left, or after
 * half an hour without a sign of life. Finishing it with "keep" moves it to the history, where it
 * is known by the positive id; finishing it otherwise removes its content.
 */
@Service
@Transactional
class PracticeSessions {

	/** How long a sound practice lives without a sign of life. */
	static final Duration IDLE = Duration.ofMinutes(30);

	/** How long another practice waits for the learner's first words. */
	static final Duration UNTOUCHED = Duration.ofDays(1);

	/** How long finishing can be repeated and still answers the same. */
	static final Duration RECEIPT = Duration.ofDays(1);

	private static final int KEPT_REQUESTS = 100;

	private static final int EXCERPT_LENGTH = 220;

	private static final int TITLE_LENGTH = 80;

	record Row(long id, PracticeRecords.Mode mode, boolean active, boolean kept, int revision, PracticeState state,
			List<String> requestIds, String title, Integer finishedRevision, Instant finishedAt, Instant createdAt,
			Instant updatedAt, Instant lastSeenAt) {

		boolean carriedOut(String requestId) {
			return requestIds.contains(requestId);
		}

		/** A typed or a live conversation. */
		boolean conversation() {
			return mode == PracticeRecords.Mode.CHAT || speaking();
		}

		boolean speaking() {
			return mode == PracticeRecords.Mode.SPEAKING;
		}

		boolean sound() {
			return mode == PracticeRecords.Mode.SHADOWING || mode == PracticeRecords.Mode.PRONUNCIATION;
		}

		/** What the browser calls this session. */
		long publicId() {
			return kept || !sound() ? id : -id;
		}

		/** Whether the learner wrote or said something worth finding again. */
		boolean touched() {
			return state.messages.stream().anyMatch(PracticeState.Message::fromLearner) || !state.draft.isBlank()
					|| !state.versions.isEmpty();
		}

	}

	private final NotebookAccess notebooks;

	private final PracticeRecords practice;

	private final PracticeAudio audio;

	private final PracticeTakes takes;

	private final JdbcClient jdbc;

	private final JsonMapper json;

	private final Clock clock;

	PracticeSessions(NotebookAccess notebooks, PracticeRecords practice, PracticeAudio audio, PracticeTakes takes,
			JdbcClient jdbc, JsonMapper json, Clock clock) {
		this.notebooks = notebooks;
		this.practice = practice;
		this.audio = audio;
		this.takes = takes;
		this.jdbc = jdbc;
		this.json = json;
		this.clock = clock;
	}

	Row create(Long userId, Long notebookId, PracticeRecords.Mode mode, PracticeState state) {
		notebooks.require(userId, notebookId);
		return jdbc.sql("""
				insert into practice_sessions (notebook_id, mode, state, created_at, updated_at, last_seen_at)
				values (:notebookId, :mode, cast(:state as jsonb), :now, :now, :now) returning *""")
			.param("notebookId", notebookId)
			.param("mode", mode.name())
			.param("state", json.writeValueAsString(state))
			.param("now", now())
			.query(this::row)
			.single();
	}

	/** Starts a shadowing from a pronunciation, or the reverse, with the same text and audio. */
	Row createFrom(Long userId, Long notebookId, PracticeRecords.Mode mode, PracticeState state, long parentId) {
		Row parent = open(userId, notebookId, parentId);
		if (!parent.sound() || parent.mode() == mode) {
			throw PracticeErrors.invalidAction();
		}
		state.inputMaterial = parent.state().inputMaterial;
		state.material = parent.state().material;
		state.soundFocus = parent.state().soundFocus;
		state.soundTarget = parent.state().soundTarget;
		Row created = create(userId, notebookId, mode, state);
		audio.copy(parent.id(), created.id());
		return created;
	}

	/** A session in the history or an active one; a sound practice is then kept alive for another half hour. */
	Row open(Long userId, Long notebookId, long publicId) {
		notebooks.require(userId, notebookId);
		return find(notebookId, publicId).orElseThrow(PracticeErrors::notFound);
	}

	/**
	 * Stores a new state if nobody else changed the session since {@code revision}. If the same
	 * request was carried out in the meantime, returns its result instead.
	 */
	Row save(Long userId, Long notebookId, Row changed, String requestId) {
		notebooks.require(userId, notebookId);
		List<String> requests = new ArrayList<>(changed.requestIds());
		requests.add(requestId);
		requests = requests.subList(Math.max(0, requests.size() - KEPT_REQUESTS), requests.size());
		boolean kept = changed.active() && !changed.sound() ? changed.touched() : changed.kept();
		String excerpt = kept ? excerpt(changed) : "";
		return jdbc.sql("""
				update practice_sessions
				set state = cast(:state as jsonb), request_ids = :requests, revision = revision + 1,
				    kept = :kept, title = case when status = 'ACTIVE' then :title else title end,
				    excerpt = case when status = 'ACTIVE' then :excerpt else excerpt end,
				    updated_at = :now, last_seen_at = :now
				where id = :id and notebook_id = :notebookId and revision = :revision
				  and status = :status
				returning *""")
			.param("state", json.writeValueAsString(changed.state()))
			.param("requests", requests.toArray(String[]::new))
			.param("now", now())
			.param("id", changed.id())
			.param("notebookId", notebookId)
			.param("revision", changed.revision())
			.param("status", changed.active() ? "ACTIVE" : "COMPLETED")
			.param("kept", kept)
			.param("title", kept ? title(changed.state(), excerpt) : "")
			.param("excerpt", cut(excerpt, EXCERPT_LENGTH))
			.query(this::row)
			.optional()
			.orElseGet(() -> {
				Row current = find(notebookId, changed.publicId()).orElseThrow(PracticeErrors::notFound);
				if (current.carriedOut(requestId)) {
					return current;
				}
				throw PracticeErrors.stale();
			});
	}

	/**
	 * Ends a session and counts it as practice if the learner wrote or said something, prepared audio
	 * to shadow or recorded something. Repeated after a lost answer it changes nothing and answers the
	 * same.
	 * @param text the learner's latest draft, null if it is the stored one
	 * @param speakingDurationMs how long the learner spoke in a live conversation, null if nothing new was measured
	 * @param keep whether a sound practice stays in the history; the others stay if there is something in them
	 */
	PracticeResponses.Session finish(Long userId, Long notebookId, long publicId, int revision, String text,
			Integer speakingDurationMs, boolean keepSound) {
		notebooks.require(userId, notebookId);
		Row row = jdbc.sql("select * from practice_sessions where id = :id and notebook_id = :notebookId for update")
			.param("id", Math.abs(publicId))
			.param("notebookId", notebookId)
			.query(this::row)
			.optional()
			.orElseThrow(PracticeErrors::notFound);
		if (row.sound() == publicId > 0) {
			// Only from the history is a sound practice known by a positive id.
			throw row.sound() && row.kept() ? PracticeErrors.completed() : PracticeErrors.notFound();
		}
		if (!row.active()) {
			// A session copied from the Python version was never finished here.
			boolean repeatable = row.finishedRevision() != null
					&& !row.finishedAt().isBefore(clock.instant().minus(RECEIPT));
			if (repeatable && row.finishedRevision() == revision + 1) {
				return receipt(row);
			}
			if (row.kept() && !row.sound()) {
				throw PracticeErrors.completed();
			}
			throw repeatable ? PracticeErrors.stale() : PracticeErrors.notFound();
		}
		if (row.sound() && row.lastSeenAt().isBefore(clock.instant().minus(IDLE))) {
			throw PracticeErrors.notFound();
		}
		if (row.revision() != revision) {
			throw PracticeErrors.stale();
		}
		PracticeState state = row.state();
		if (text != null) {
			state.draft = text;
		}
		if (row.speaking()) {
			state.spokenFor(speakingDurationMs);
		}
		boolean practised = switch (row.mode()) {
			case CHAT, SPEAKING -> state.messages.stream().anyMatch(PracticeState.Message::fromLearner);
			case SHADOWING -> !audio.segments(row.id()).isEmpty();
			case PRONUNCIATION -> !takes.list(row.id()).isEmpty();
			default -> !state.draft.isBlank();
		};
		boolean keep = row.sound() ? keepSound : row.touched();
		if (!keep && row.sound()) {
			audio.delete(row.id());
			takes.deleteAll(row.id());
		}
		if (practised) {
			practice.record(userId, notebookId, "practice-session:" + row.id(), row.mode());
		}
		String excerpt = keep ? excerpt(row) : "";
		return receipt(jdbc.sql("""
				update practice_sessions
				set status = 'COMPLETED', kept = :keep, state = cast(:state as jsonb), request_ids = '{}',
				    title = :title, excerpt = :excerpt, revision = revision + 1, finished_revision = revision + 1,
				    finished_at = :now, updated_at = :now
				where id = :id returning *""")
			.param("keep", keep)
			.param("state", keep ? json.writeValueAsString(state) : "{}")
			.param("title", keep ? title(state, excerpt) : "")
			.param("excerpt", cut(excerpt, EXCERPT_LENGTH))
			.param("now", now())
			.param("id", row.id())
			.query(this::row)
			.single());
	}

	/** For sound practices. Fails with 404 when the content is gone, so the page can tell the learner. */
	void keepAlive(Long userId, Long notebookId, long publicId) {
		notebooks.require(userId, notebookId);
		if (find(notebookId, publicId).isEmpty() && jdbc.sql("""
				select count(*) from practice_sessions
				where id = :id and notebook_id = :notebookId and finished_revision is not null
				  and finished_at >= :since""")
			.param("id", -publicId)
			.param("notebookId", notebookId)
			.param("since", Timestamp.from(clock.instant().minus(RECEIPT)))
			.query(Integer.class)
			.single() == 0) {
			throw PracticeErrors.notFound();
		}
	}

	/** Leaving a sound practice deletes it; a finished one is not touched by a late request. */
	void discard(Long userId, Long notebookId, long publicId) {
		notebooks.require(userId, notebookId);
		jdbc.sql("""
				delete from practice_sessions
				where id = :id and notebook_id = :notebookId and status = 'ACTIVE'
				  and mode in ('SHADOWING', 'PRONUNCIATION')""")
			.param("id", -publicId)
			.param("notebookId", notebookId)
			.update();
	}

	/** Deletes from the history; the practice stays in the statistics. */
	void delete(Long userId, Long notebookId, long id) {
		notebooks.require(userId, notebookId);
		int deleted = jdbc.sql("delete from practice_sessions where id = :id and notebook_id = :notebookId and kept")
			.param("id", id)
			.param("notebookId", notebookId)
			.update();
		if (deleted == 0) {
			throw PracticeErrors.notFound();
		}
	}

	int deleteExpired() {
		return jdbc.sql("""
				delete from practice_sessions
				where not kept
				  and case when status = 'COMPLETED' then finished_at < :receipt
				           when mode in ('SHADOWING', 'PRONUNCIATION') then last_seen_at < :idle
				           else last_seen_at < :untouched end""")
			.param("idle", Timestamp.from(clock.instant().minus(IDLE)))
			.param("untouched", Timestamp.from(clock.instant().minus(UNTOUCHED)))
			.param("receipt", Timestamp.from(clock.instant().minus(RECEIPT)))
			.update();
	}

	private Optional<Row> find(Long notebookId, long publicId) {
		if (publicId > 0) {
			return jdbc.sql("""
					select * from practice_sessions
					where id = :id and notebook_id = :notebookId
					  and (kept or status = 'ACTIVE' and mode not in ('SHADOWING', 'PRONUNCIATION'))""")
				.param("id", publicId)
				.param("notebookId", notebookId)
				.query(this::row)
				.optional();
		}
		return jdbc.sql("""
				update practice_sessions set last_seen_at = :now
				where id = :id and notebook_id = :notebookId and status = 'ACTIVE' and last_seen_at >= :since
				  and mode in ('SHADOWING', 'PRONUNCIATION')
				returning *""")
			.param("now", now())
			.param("id", -publicId)
			.param("notebookId", notebookId)
			.param("since", Timestamp.from(clock.instant().minus(IDLE)))
			.query(this::row)
			.optional();
	}

	PracticeResponses.Session view(Row row) {
		PracticeState state = row.state();
		Boolean stale = null;
		if (row.conversation() && state.feedback != null) {
			stale = !ChatRules.snapshot(state.messages, row.speaking()).equals(state.feedback.transcriptSnapshot());
		}
		List<String> ready = row.sound() ? audio.segments(row.id()) : null;
		return new PracticeResponses.Session(row.publicId(), row.mode().name().toLowerCase(Locale.ROOT),
				row.active() ? "active" : "completed", row.revision(),
				new PracticeResponses.StateView(state, row.kept() ? true : null, row.kept() && !row.active() ? row.title() : null, stale,
						row.sound() ? SoundRules.sound(state) : null, ready),
				ready != null && ready.contains(SoundRules.WHOLE), row.createdAt(), row.updatedAt(), null);
	}

	/** The answer to finishing: no content, and still under the id it was finished with. */
	private static PracticeResponses.Session receipt(Row row) {
		return new PracticeResponses.Session(row.sound() ? -row.id() : row.id(), row.mode().name().toLowerCase(Locale.ROOT),
				"completed", row.finishedRevision(), PracticeResponses.StateView.EMPTY, false, row.createdAt(),
				row.finishedAt(), row.kept() ? row.id() : null);
	}

	private static String title(PracticeState state, String excerpt) {
		String title = excerpt;
		if (state.feedback != null && state.feedback.title() != null && !state.feedback.title().isBlank()) {
			title = state.feedback.title();
		}
		else if (state.assignment != null) {
			title = state.assignment.title();
		}
		else if (state.material != null && !WritingRules.blank(state.material.title())) {
			title = state.material.title();
		}
		else if (!state.topic.isBlank()) {
			title = state.topic;
		}
		return cut(title.strip(), TITLE_LENGTH).strip();
	}

	/** A conversation is recognised by the learner's first message that says more than a greeting. */
	private static String excerpt(Row row) {
		PracticeState state = row.state();
		String text = row.sound() ? SoundRules.passage(state) : state.draft;
		if (row.conversation()) {
			List<String> said = state.messages.stream()
				.filter(PracticeState.Message::fromLearner)
				.map(PracticeState.Message::text)
				.toList();
			text = said.stream()
				.filter(message -> message.strip().length() > 12)
				.findFirst()
				.orElse(said.isEmpty() ? state.draft : said.getFirst());
		}
		return (text.isBlank() ? state.inputMaterial : text).strip().replaceAll("(?U)\\s+", " ");
	}

	private static String cut(String text, int length) {
		return text.codePointCount(0, text.length()) <= length ? text
				: text.substring(0, text.offsetByCodePoints(0, length));
	}

	private Row row(ResultSet rs, int number) throws SQLException {
		PracticeState state = json.readValue(rs.getString("state"), PracticeState.class);
		state.messages = ChatRules.withIds(state.messages);
		Array requests = rs.getArray("request_ids");
		return new Row(rs.getLong("id"), PracticeRecords.Mode.valueOf(rs.getString("mode")),
				"ACTIVE".equals(rs.getString("status")), rs.getBoolean("kept"), rs.getInt("revision"), state,
				List.of((String[]) requests.getArray()), rs.getString("title"),
				rs.getObject("finished_revision", Integer.class), instant(rs, "finished_at"), instant(rs, "created_at"),
				instant(rs, "updated_at"), instant(rs, "last_seen_at"));
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

	private Timestamp now() {
		return Timestamp.from(clock.instant());
	}

}
