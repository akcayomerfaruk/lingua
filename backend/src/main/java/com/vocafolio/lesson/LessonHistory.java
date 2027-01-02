package com.vocafolio.lesson;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import com.vocafolio.entry.EntryKind;
import com.vocafolio.notebook.NotebookAccess;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.json.JsonMapper;

/**
 * Lists finished lessons. They are what the statistics and the review plan rest on, so they cannot be
 * deleted one by one; with the word or topic itself they leave this list.
 */
@Service
class LessonHistory {

	private static final String ENTRIES = """
			from study_records r
			join (select 'WORD' as kind, uid, notebook_id, id, term as name, level from words
			      union all
			      select 'TOPIC', uid, notebook_id, id, title, level from topics) e
			  on e.kind = r.entry_kind and e.uid = r.entry_uid and e.notebook_id = r.notebook_id
			where r.notebook_id = :notebookId
			""";

	private final NotebookAccess notebooks;

	private final JdbcClient jdbc;

	private final JsonMapper json;

	LessonHistory(NotebookAccess notebooks, JdbcClient jdbc, JsonMapper json) {
		this.notebooks = notebooks;
		this.jdbc = jdbc;
		this.json = json;
	}

	/** {@code query} is searched in the names. A page past the last shows the last. */
	@Transactional(readOnly = true)
	LessonHistoryResponse.Page page(Long userId, Long notebookId, EntryKind kind, String query, int page, int size,
			boolean oldestFirst) {
		notebooks.require(userId, notebookId);
		String search = query.strip();
		String from = ENTRIES + """
				  and r.entry_kind = :kind
				  and (:search = '' or strpos(search_key(e.name), search_key(:search)) > 0)
				""";
		int total = jdbc.sql("select count(*) " + from)
			.param("notebookId", notebookId)
			.param("kind", kind.name())
			.param("search", search)
			.query(Integer.class)
			.single();
		int shown = Math.min(page, Math.max(1, (total + size - 1) / size));
		String order = oldestFirst ? "r.occurred_at, r.id" : "r.occurred_at desc, r.id desc";
		List<LessonHistoryResponse.Item> items = jdbc
			.sql("select r.id, e.id as entry_id, e.name, e.level, r.mode, r.occurred_at " + from + " order by " + order
					+ " limit :limit offset :offset")
			.param("notebookId", notebookId)
			.param("kind", kind.name())
			.param("search", search)
			.param("limit", size)
			.param("offset", (shown - 1) * size)
			.query((rs, row) -> item(rs))
			.list();
		return new LessonHistoryResponse.Page(items, total, shown, size);
	}

	@Transactional(readOnly = true)
	LessonHistoryResponse.Detail detail(Long userId, Long notebookId, Long id) {
		notebooks.require(userId, notebookId);
		return jdbc.sql("""
				select r.id, e.id as entry_id, e.name, e.level, r.mode, r.occurred_at, r.entry_kind, r.event_key,
				       r.recall_correct, r.recall_attempts, r.mistakes, r.hints
				""" + ENTRIES + " and r.id = :id")
			.param("notebookId", notebookId)
			.param("id", id)
			.query((rs, row) -> {
				List<Action> actions = actions(EntryKind.valueOf(rs.getString("entry_kind")), rs.getLong("entry_id"),
						rs.getString("event_key"));
				int revealed = (int) actions.stream().filter(action -> action.type() == LessonAction.REVEAL).count();
				// The record counts hints and shown answers together.
				return new LessonHistoryResponse.Detail(item(rs), rs.getInt("recall_correct"),
						rs.getInt("recall_attempts"), rs.getInt("mistakes"), Math.max(0, rs.getInt("hints") - revealed),
						revealed, written(actions));
			})
			.optional()
			.orElseThrow(LessonErrors::notFound);
	}

	private record Action(LessonAction type, Exercise exercise, String answer, Judgement judgement) {
	}

	/**
	 * The event key names the lesson and the attempt; see {@link LessonStore}. The lesson is found by its
	 * entry, so that only its own actions are read and not those of the whole notebook.
	 */
	private List<Action> actions(EntryKind kind, Long entryId, String eventKey) {
		return jdbc.sql("""
				select a.action, a.exercise, a.answer, a.judgement from lesson_actions a
				join lessons l on l.id = a.lesson_id
				where l.%s = :entryId and 'lesson:' || a.lesson_id || ':' || a.attempt_id = :eventKey
				order by a.id""".formatted(kind == EntryKind.WORD ? "word_id" : "topic_id"))
			.param("entryId", entryId)
			.param("eventKey", eventKey)
			.query((rs, row) -> new Action(LessonAction.valueOf(rs.getString("action")),
					read(rs.getString("exercise"), Exercise.class), rs.getString("answer"),
					read(rs.getString("judgement"), Judgement.class)))
			.list();
	}

	/** Writing begins after the fifth accepted order. Answers that did not count are left out. */
	private static List<LessonHistoryResponse.Sentence> written(List<Action> actions) {
		List<LessonHistoryResponse.Sentence> sentences = new ArrayList<>();
		int accepted = 0;
		for (Action action : actions) {
			if (action.judgement() == null || !action.judgement().verdict().counts()) {
				continue;
			}
			if (accepted >= DraftCheck.EXERCISES) {
				sentences.add(sentence(action));
			}
			if (action.judgement().verdict().accepted()) {
				accepted++;
			}
		}
		return sentences;
	}

	private static LessonHistoryResponse.Sentence sentence(Action action) {
		Judgement judgement = action.judgement();
		boolean accepted = judgement.verdict().accepted();
		boolean flawless = accepted && judgement.verdict() != Judgement.Verdict.FOCUS_CORRECT;
		String correction = judgement.corrected().isBlank() && !flawless ? action.exercise().sentence()
				: judgement.corrected();
		String explanation = judgement.explanation().isBlank()
				? judgement.issues().stream().map(Judgement.Issue::explanation).findFirst().orElse("")
				: judgement.explanation();
		return new LessonHistoryResponse.Sentence(action.exercise().translation(), action.answer(), accepted,
				correction, explanation);
	}

	private <T> T read(String value, Class<T> type) {
		return value == null ? null : json.readValue(value, type);
	}

	private static LessonHistoryResponse.Item item(ResultSet rs) throws SQLException {
		return new LessonHistoryResponse.Item(rs.getLong("id"), rs.getLong("entry_id"), rs.getString("name"),
				rs.getString("level"), LessonHistoryResponse.Mode.valueOf(rs.getString("mode")),
				rs.getTimestamp("occurred_at").toInstant());
	}

}
