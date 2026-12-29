package com.vocafolio.entry;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.vocafolio.notebook.NotebookInfo;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * The query behind the word list. Plain SQL, because filtering, searching and sorting are the
 * database's work here; a page always takes three queries, however many words it shows.
 */
@Repository
class WordSearch {

	private final EntrySearch entries;

	private final JdbcClient jdbc;

	WordSearch(EntrySearch entries, JdbcClient jdbc) {
		this.entries = entries;
		this.jdbc = jdbc;
	}

	EntryPage<WordListItem> page(NotebookInfo notebook, WordQuery query, LocalDate today) {
		var filter = new EntryFilter(EntryTable.WORDS, notebook.id()).search(query.search())
			.statuses(query.statuses())
			.levels(query.levels())
			.partsOfSpeech(query.partsOfSpeech())
			.labels(query.labelIds());
		if (query.due()) {
			filter.dueOn(today);
		}
		return entries.page(filter, query.page(), query.pageSize(), params -> {
			params.put("nativeLanguage", notebook.nativeLanguage());
			List<WordListItem> items = jdbc.sql("""
					select e.id, e.term, e.lexical_kind, p.value as primary_meaning, e.phonetic, e.phonetic_native,
					       e.part_of_speech, e.level, e.learning_status, e.next_review_date
					from words e
					left join word_meanings p on p.word_id = e.id and p.language_code = :nativeLanguage
					where %s
					order by %s
					limit :limit offset :offset""".formatted(filter.where(), query.sort().sql(EntryTable.WORDS)))
				.params(params)
				.query(WordSearch::item)
				.list();
			addLabels(items);
			return items;
		});
	}

	StatusCounts counts(Long notebookId) {
		return entries.counts(EntryTable.WORDS, notebookId);
	}

	private void addLabels(List<WordListItem> items) {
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

	private static WordListItem item(ResultSet rs, int rowNumber) throws SQLException {
		return new WordListItem(rs.getLong("id"), rs.getString("term"),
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
