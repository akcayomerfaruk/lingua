package com.lingua.entry;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.lingua.notebook.NotebookInfo;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Read-only queries behind the word list. Plain SQL, because filtering, searching and sorting are
 * the database's work here; a page always takes three queries, however many words it shows.
 */
@Repository
class WordSearch {

	private final JdbcClient jdbc;

	WordSearch(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	WordPage page(NotebookInfo notebook, WordQuery query) {
		Map<String, Object> params = new HashMap<>();
		String where = where(notebook, query, params);
		long total = jdbc.sql("select count(*) from words w where " + where)
			.params(params)
			.query(Long.class)
			.single();
		int totalPages = (int) Math.max(1, Math.ceilDiv(total, query.pageSize()));
		// Deleting the last word of the last page must not leave the user on an empty page.
		int page = Math.min(query.page(), totalPages);

		params.put("nativeLanguage", notebook.nativeLanguage());
		params.put("limit", query.pageSize());
		params.put("offset", (page - 1) * query.pageSize());
		List<WordPage.Item> items = jdbc.sql("""
				select w.id, w.term, w.lexical_kind, m.value as primary_meaning, w.phonetic, w.phonetic_native,
				       w.part_of_speech, w.level, w.learning_status, w.next_review_date
				from words w
				left join word_meanings m on m.word_id = w.id and m.language_code = :nativeLanguage
				where %s
				order by %s
				limit :limit offset :offset""".formatted(where, query.sort().sql()))
			.params(params)
			.query(WordSearch::item)
			.list();
		addLabels(items);
		return new WordPage(items, page, query.pageSize(), total, totalPages);
	}

	WordCounts counts(Long notebookId) {
		Map<LearningStatus, Long> counts = new EnumMap<>(LearningStatus.class);
		jdbc.sql("select learning_status, count(*) from words where notebook_id = :notebookId group by learning_status")
			.param("notebookId", notebookId)
			.query(rs -> {
				counts.put(LearningStatus.valueOf(rs.getString(1)), rs.getLong(2));
			});
		long total = counts.values().stream().mapToLong(Long::longValue).sum();
		return new WordCounts(total, counts.getOrDefault(LearningStatus.NEW, 0L),
				counts.getOrDefault(LearningStatus.LEARNING, 0L), counts.getOrDefault(LearningStatus.REVIEWING, 0L),
				counts.getOrDefault(LearningStatus.LEARNED, 0L));
	}

	/** The text holds only fixed conditions; every value from the request becomes a parameter. */
	private static String where(NotebookInfo notebook, WordQuery query, Map<String, Object> params) {
		List<String> conditions = new ArrayList<>(List.of("w.notebook_id = :notebookId"));
		params.put("notebookId", notebook.id());
		if (!query.search().isEmpty()) {
			// position() has no wildcards, so "%" and "_" are ordinary characters.
			conditions.add("""
					(position(search_key(:search) in search_key(w.term)) > 0
					 or exists (select 1 from word_meanings s where s.word_id = w.id
					            and position(search_key(:search) in search_key(s.value)) > 0))""");
			params.put("search", query.search());
		}
		addChoice(conditions, params, "w.learning_status in (:statuses)", "statuses", names(query.statuses()));
		addChoice(conditions, params, "w.level in (:levels)", "levels", names(query.levels()));
		addChoice(conditions, params, "w.part_of_speech in (:partsOfSpeech)", "partsOfSpeech",
				names(query.partsOfSpeech()));
		addChoice(conditions, params,
				"exists (select 1 from word_labels wl where wl.word_id = w.id and wl.label_id in (:labelIds))",
				"labelIds", query.labelIds());
		return String.join(" and ", conditions);
	}

	private static void addChoice(List<String> conditions, Map<String, Object> params, String condition, String name,
			Collection<?> values) {
		if (!values.isEmpty()) {
			conditions.add(condition);
			params.put(name, values);
		}
	}

	private static List<String> names(List<? extends Enum<?>> values) {
		return values.stream().<String>map(Enum::name).toList();
	}

	private void addLabels(List<WordPage.Item> items) {
		if (items.isEmpty()) {
			return;
		}
		Map<Long, List<LabelResponse>> byWord = new HashMap<>();
		items.forEach(item -> byWord.put(item.id(), item.labels()));
		jdbc.sql("""
				select wl.word_id, l.id, l.scope, l.name, l.color
				from word_labels wl join labels l on l.id = wl.label_id
				where wl.word_id in (:wordIds)
				order by l.position, l.id""").param("wordIds", byWord.keySet()).query(rs -> {
			byWord.get(rs.getLong("word_id"))
				.add(new LabelResponse(rs.getLong("id"), LabelScope.valueOf(rs.getString("scope")),
						rs.getString("name"), rs.getString("color")));
		});
	}

	private static WordPage.Item item(ResultSet rs, int rowNumber) throws SQLException {
		return new WordPage.Item(rs.getLong("id"), rs.getString("term"),
				LexicalKind.valueOf(rs.getString("lexical_kind")), rs.getString("primary_meaning"),
				rs.getString("phonetic"), rs.getString("phonetic_native"),
				enumOrNull(PartOfSpeech.class, rs.getString("part_of_speech")),
				enumOrNull(Level.class, rs.getString("level")), LearningStatus.valueOf(rs.getString("learning_status")),
				rs.getObject("next_review_date", LocalDate.class), new ArrayList<>());
	}

	private static <E extends Enum<E>> E enumOrNull(Class<E> type, String name) {
		return name == null ? null : Enum.valueOf(type, name);
	}

}
