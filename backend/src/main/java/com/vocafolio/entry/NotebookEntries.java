package com.vocafolio.entry;

import java.time.Clock;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.vocafolio.notebook.NotebookInfo;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * What the practice areas may read from a notebook and add to it. The caller has already checked
 * that the notebook belongs to the user. Names are compared like the search does: case, the
 * Turkish i letters and repeated spaces make no difference.
 */
@Component
public class NotebookEntries {

	/** A studied word for a practice text; {@code meaning} is in the native language. */
	public record PracticeWord(Long id, String term, String meaning, String level) {
	}

	public record PracticeTopic(Long id, String title, String description) {
	}

	/** A word with the same term and its meaning in the native language, if it has one. */
	public record SameWord(Long id, String meaning) {
	}

	public record SameTopic(Long id, String description) {
	}

	/**
	 * A word collected from a text. {@code meanings} is keyed by language code; part of speech and
	 * level use the API's names, for example "noun" and "A2".
	 */
	public record NewWord(String term, boolean phrase, String partOfSpeech, String level, String phonetic,
			String phoneticNative, String pronunciationNoteNative, String definitionTarget, String exampleSentence,
			String exampleTranslation, String synonyms, String antonyms, String wordFamily,
			Map<String, String> meanings) {
	}

	private static final String SAME_NAME = "regexp_replace(search_key(%s), '\\s+', ' ', 'g') "
			+ "= regexp_replace(search_key(btrim(:name)), '\\s+', ' ', 'g')";

	private final JdbcClient jdbc;

	private final WordRepository words;

	private final TopicRepository topics;

	private final Clock clock;

	NotebookEntries(JdbcClient jdbc, WordRepository words, TopicRepository topics, Clock clock) {
		this.jdbc = jdbc;
		this.words = words;
		this.topics = topics;
		this.clock = clock;
	}

	/**
	 * Words in review or learned; the given ones, or at most {@code limit} chosen at random when
	 * {@code ids} is null.
	 */
	public List<PracticeWord> studiedWords(NotebookInfo notebook, List<Long> ids, int limit) {
		return jdbc.sql("""
				select w.id, w.term, m.value as meaning, w.level from words w
				left join word_meanings m on m.word_id = w.id and m.language_code = :nativeLanguage
				where w.notebook_id = :notebookId and w.learning_status in ('REVIEWING', 'LEARNED')
				  and (:all or w.id = any(:ids))
				order by random() limit :limit""")
			.param("nativeLanguage", notebook.nativeLanguage())
			.param("notebookId", notebook.id())
			.param("all", ids == null)
			.param("ids", ids == null ? new Long[0] : ids.toArray(Long[]::new))
			.param("limit", limit)
			.query((rs, row) -> new PracticeWord(rs.getLong("id"), rs.getString("term"), rs.getString("meaning"),
					rs.getString("level")))
			.list();
	}

	/** Like {@link #studiedWords}, for topics. */
	public List<PracticeTopic> studiedTopics(NotebookInfo notebook, List<Long> ids, int limit) {
		return jdbc.sql("""
				select id, title, description from topics
				where notebook_id = :notebookId and learning_status in ('REVIEWING', 'LEARNED')
				  and (:all or id = any(:ids))
				order by random() limit :limit""")
			.param("notebookId", notebook.id())
			.param("all", ids == null)
			.param("ids", ids == null ? new Long[0] : ids.toArray(Long[]::new))
			.param("limit", limit)
			.query((rs, row) -> new PracticeTopic(rs.getLong("id"), rs.getString("title"),
					rs.getString("description")))
			.list();
	}

	public List<SameWord> wordsNamed(NotebookInfo notebook, String term) {
		return jdbc.sql("""
				select w.id, m.value as meaning from words w
				left join word_meanings m on m.word_id = w.id and m.language_code = :nativeLanguage
				where w.notebook_id = :notebookId and %s order by w.id""".formatted(SAME_NAME.formatted("w.term")))
			.param("nativeLanguage", notebook.nativeLanguage())
			.param("notebookId", notebook.id())
			.param("name", term)
			.query((rs, row) -> new SameWord(rs.getLong("id"), rs.getString("meaning")))
			.list();
	}

	public List<SameTopic> topicsNamed(NotebookInfo notebook, String title) {
		return jdbc.sql("select id, description from topics where notebook_id = :notebookId and %s order by id"
			.formatted(SAME_NAME.formatted("title")))
			.param("notebookId", notebook.id())
			.param("name", title)
			.query((rs, row) -> new SameTopic(rs.getLong("id"), rs.getString("description")))
			.list();
	}

	/**
	 * Lets one collection at a time add entries to this notebook until the transaction ends, so
	 * a request sent twice finds the entries of the first instead of adding them again.
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public void lockForAdding(Long notebookId) {
		jdbc.sql("select pg_advisory_xact_lock(:key)").param("key", notebookId).query(Object.class).single();
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public Long addWord(NotebookInfo notebook, NewWord word) {
		var request = new WordRequest(word.term(), word.phrase() ? LexicalKind.PHRASE : LexicalKind.WORD,
				word.phonetic(), word.phoneticNative(), word.pronunciationNoteNative(),
				enumOrNull(PartOfSpeech.class, word.partOfSpeech()), enumOrNull(Level.class, word.level()),
				word.definitionTarget(), word.exampleSentence(), word.exampleTranslation(), word.synonyms(),
				word.antonyms(), word.wordFamily(), word.meanings(), List.of(), null, null);
		var created = new Word(notebook.id(), request, WordService.meanings(notebook, request), List.of(),
				clock.instant());
		return words.saveAndFlush(created).getId();
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public Long addTopic(NotebookInfo notebook, String title, String description, String level) {
		var created = new Topic(notebook.id(), title.strip(), description, enumOrNull(Level.class, level), List.of(),
				clock.instant());
		return topics.saveAndFlush(created).getId();
	}

	private static <E extends Enum<E>> E enumOrNull(Class<E> type, String name) {
		return name == null || name.isBlank() ? null : Enum.valueOf(type, name.strip().toUpperCase(Locale.ROOT));
	}

}
