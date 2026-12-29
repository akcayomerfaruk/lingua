package com.vocafolio.listening;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.function.Consumer;

import com.vocafolio.common.WavAudio;
import com.vocafolio.common.WordCount;
import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.study.PracticeRecords;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.json.JsonMapper;

/**
 * Stores the listenings and their audio. When the last question is checked, the listening is
 * finished and counted as practice in the same transaction.
 */
@Service
@Transactional
class Listenings {

	/** How long an unfinished preparation can be continued. */
	static final Duration PREPARATION = Duration.ofDays(1);

	private static final int EXCERPT_LENGTH = 220;

	private static final String ROW = "l.*, exists (select 1 from listening_audio a where a.listening_id = l.id) as has_audio";

	record Row(long id, int revision, ListeningState state, boolean hasAudio, Instant finishedAt, Instant createdAt,
			Instant updatedAt) {

		boolean finished() {
			return finishedAt != null;
		}

	}

	private final NotebookAccess notebooks;

	private final PracticeRecords practice;

	private final JdbcClient jdbc;

	private final JsonMapper json;

	private final Clock clock;

	Listenings(NotebookAccess notebooks, PracticeRecords practice, JdbcClient jdbc, JsonMapper json, Clock clock) {
		this.notebooks = notebooks;
		this.practice = practice;
		this.jdbc = jdbc;
		this.json = json;
		this.clock = clock;
	}

	Row create(Long userId, Long notebookId, ListeningState state) {
		notebooks.require(userId, notebookId);
		long id = jdbc.sql("""
				insert into listenings (notebook_id, state, created_at, updated_at)
				values (:notebookId, cast(:state as jsonb), :now, :now) returning id""")
			.param("notebookId", notebookId)
			.param("state", json.writeValueAsString(state))
			.param("now", now())
			.query(Long.class)
			.single();
		return require(notebookId, id, false);
	}

	@Transactional(readOnly = true)
	Row open(Long userId, Long notebookId, long id) {
		notebooks.require(userId, notebookId);
		return require(notebookId, id, false);
	}

	/** Changes the state if nobody else changed the listening since {@code revision}. */
	Row change(Long userId, Long notebookId, long id, int revision, Consumer<ListeningState> change) {
		notebooks.require(userId, notebookId);
		Row row = require(notebookId, id, true);
		if (row.revision() != revision) {
			throw ListeningErrors.stale();
		}
		change.accept(row.state());
		return save(notebookId, row);
	}

	/** Keeps the first audio; {@code change} is not applied to a listening that already has one. */
	Row addAudio(Long userId, Long notebookId, long id, int revision, WavAudio audio, Consumer<ListeningState> change) {
		notebooks.require(userId, notebookId);
		Row row = require(notebookId, id, true);
		if (row.hasAudio()) {
			return row;
		}
		if (row.revision() != revision) {
			throw ListeningErrors.stale();
		}
		jdbc.sql("insert into listening_audio (listening_id, audio, seconds) values (:id, :audio, :seconds)")
			.param("id", id)
			.param("audio", audio.file())
			.param("seconds", audio.seconds())
			.update();
		change.accept(row.state());
		return save(notebookId, row);
	}

	/** Checks one question, which keeps its first answer. */
	Row answer(Long userId, Long notebookId, long id, int revision, int question, int option) {
		notebooks.require(userId, notebookId);
		Row row = require(notebookId, id, true);
		ListeningState state = row.state();
		ListeningState.Check previous = state.check(question);
		if (previous != null) {
			if (previous.selected() == option) {
				return row;
			}
			throw ListeningErrors.answerChanged();
		}
		if (row.finished()) {
			throw ListeningErrors.completed();
		}
		if (row.revision() != revision) {
			throw ListeningErrors.stale();
		}
		if (!row.hasAudio() || state.material == null || question >= state.material.questions().size()
				|| option >= state.material.questions().get(question).options().size()) {
			throw ListeningErrors.invalidAnswers();
		}
		int count = state.material.questions().size();
		state.addCheck(question,
				new ListeningState.Check(option, state.material.questions().get(question).answer() == option));
		Integer[] selections = new Integer[count];
		for (int i = 0; i < count; i++) {
			ListeningState.Check check = state.check(i);
			selections[i] = check != null ? Integer.valueOf(check.selected())
					: state.selections == null || i >= state.selections.size() ? null : state.selections.get(i);
		}
		state.selections = Arrays.asList(selections);
		if (state.listeningChecks.size() == count) {
			state.results = List.copyOf(state.listeningChecks.values());
			jdbc.sql("update listenings set finished_at = :now, correct_count = :correct where id = :id")
				.param("now", now())
				.param("correct", state.results.stream().filter(ListeningState.Check::correct).count())
				.param("id", id)
				.update();
			practice.record(userId, notebookId, "listening:" + id, PracticeRecords.Mode.LISTENING);
		}
		return save(notebookId, row);
	}

	@Transactional(readOnly = true)
	Optional<byte[]> audio(Long userId, Long notebookId, long id) {
		notebooks.require(userId, notebookId);
		return jdbc.sql("""
				select a.audio from listening_audio a join listenings l on l.id = a.listening_id
				where l.id = :id and l.notebook_id = :notebookId""")
			.param("id", id)
			.param("notebookId", notebookId)
			.query((rs, number) -> rs.getBytes(1))
			.optional();
	}

	/** The practice stays in the statistics. */
	void delete(Long userId, Long notebookId, long id) {
		notebooks.require(userId, notebookId);
		int deleted = jdbc.sql("delete from listenings where id = :id and notebook_id = :notebookId")
			.param("id", id)
			.param("notebookId", notebookId)
			.update();
		if (deleted == 0) {
			throw ListeningErrors.notFound();
		}
	}

	/** {@code query} is searched in the titles. A page past the last shows the last. */
	@Transactional(readOnly = true)
	ListeningResponses.HistoryPage history(Long userId, Long notebookId, String query, int page, int size,
			boolean oldestFirst) {
		notebooks.require(userId, notebookId);
		String search = query.strip();
		String where = """
				where l.notebook_id = :notebookId and l.ready
				  and (:search = '' or strpos(search_key(l.title), search_key(:search)) > 0)""";
		int total = jdbc.sql("select count(*) from listenings l " + where)
			.param("notebookId", notebookId)
			.param("search", search)
			.query(Integer.class)
			.single();
		int shown = Math.min(page, Math.max(1, (total + size - 1) / size));
		String order = oldestFirst ? "l.created_at, l.id" : "l.created_at desc, l.id desc";
		List<ListeningResponses.HistoryItem> items = jdbc.sql("""
				select l.id, l.title, l.correct_count, l.finished_at, l.created_at, l.updated_at, a.seconds,
				       l.state ->> 'topic' as topic, l.state ->> 'level' as level,
				       l.state #>> '{material,passage}' as passage,
				       jsonb_array_length(l.state #> '{material,questions}') as questions
				from listenings l join listening_audio a on a.listening_id = l.id
				%s order by %s limit :limit offset :offset""".formatted(where, order))
			.param("notebookId", notebookId)
			.param("search", search)
			.param("limit", size)
			.param("offset", (shown - 1) * size)
			.query((rs, number) -> {
				String passage = rs.getString("passage");
				return new ListeningResponses.HistoryItem(rs.getLong("id"), ListeningResponses.MODE,
						status(rs.getTimestamp("finished_at") != null), rs.getString("topic"), rs.getString("title"),
						rs.getString("level"), excerpt(passage), WordCount.of(passage), rs.getInt("questions"),
						rs.getObject("correct_count", Integer.class), true, rs.getDouble("seconds"),
						rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("updated_at").toInstant());
			})
			.list();
		return new ListeningResponses.HistoryPage(items, total, shown, size);
	}

	int deleteAbandoned() {
		return jdbc.sql("delete from listenings where not ready and updated_at < :before")
			.param("before", Timestamp.from(clock.instant().minus(PREPARATION)))
			.update();
	}

	static ListeningResponses.Session view(Row row) {
		row.state().hideAnswers();
		return new ListeningResponses.Session(row.id(), ListeningResponses.MODE, status(row.finished()),
				row.revision(), row.state(), row.hasAudio(), row.createdAt(), row.updatedAt());
	}

	private Row save(Long notebookId, Row row) {
		ListeningState state = row.state();
		jdbc.sql("""
				update listenings l set state = cast(:state as jsonb), title = :title, revision = revision + 1,
				       ready = :complete and exists (select 1 from listening_audio a where a.listening_id = l.id),
				       updated_at = :now
				where id = :id""")
			.param("state", json.writeValueAsString(state))
			.param("title", state.material == null ? "" : state.material.title())
			.param("complete", state.material != null && !state.material.questions().isEmpty())
			.param("now", now())
			.param("id", row.id())
			.update();
		return require(notebookId, row.id(), false);
	}

	private Row require(Long notebookId, long id, boolean lock) {
		return jdbc.sql("select " + ROW + " from listenings l where l.id = :id and l.notebook_id = :notebookId"
				+ (lock ? " for update of l" : ""))
			.param("id", id)
			.param("notebookId", notebookId)
			.query(this::row)
			.optional()
			.orElseThrow(ListeningErrors::notFound);
	}

	private Row row(ResultSet rs, int number) throws SQLException {
		Timestamp finished = rs.getTimestamp("finished_at");
		return new Row(rs.getLong("id"), rs.getInt("revision"),
				json.readValue(rs.getString("state"), ListeningState.class), rs.getBoolean("has_audio"),
				finished == null ? null : finished.toInstant(), rs.getTimestamp("created_at").toInstant(),
				rs.getTimestamp("updated_at").toInstant());
	}

	private static String status(boolean finished) {
		return finished ? "completed" : "active";
	}

	private static String excerpt(String passage) {
		return passage.codePointCount(0, passage.length()) <= EXCERPT_LENGTH ? passage
				: passage.substring(0, passage.offsetByCodePoints(0, EXCERPT_LENGTH));
	}

	private Timestamp now() {
		return Timestamp.from(clock.instant());
	}

}
