package com.vocafolio.entry;

import java.sql.Timestamp;
import java.util.Collection;
import java.util.stream.Stream;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes many new entries at once. JPA would send every word, meaning and label on its own and wait
 * for each answer, which takes seconds for a large file. The meanings and labels find their entry
 * by its uid, because the ids are only known to the database.
 */
@Repository
@Transactional(propagation = Propagation.MANDATORY)
class NewEntries {

	private final NamedParameterJdbcTemplate jdbc;

	NewEntries(NamedParameterJdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	void addWords(Collection<Word> words) {
		write("""
				insert into words (uid, notebook_id, term, lexical_kind, phonetic, phonetic_native,
				                   pronunciation_note_native, part_of_speech, level, definition_target,
				                   example_sentence, example_translation, synonyms, antonyms, word_family,
				                   learning_status, review_stage, created_at, updated_at, version)
				values (:uid, :notebookId, :term, :lexicalKind, :phonetic, :phoneticNative,
				        :pronunciationNoteNative, :partOfSpeech, :level, :definitionTarget,
				        :exampleSentence, :exampleTranslation, :synonyms, :antonyms, :wordFamily,
				        :learningStatus, :reviewStage, :createdAt, :updatedAt, 0)""",
				words.stream()
					.map(word -> entry(word).addValue("term", word.getTerm())
						.addValue("lexicalKind", word.getLexicalKind().name())
						.addValue("phonetic", word.getPhonetic())
						.addValue("phoneticNative", word.getPhoneticNative())
						.addValue("pronunciationNoteNative", word.getPronunciationNoteNative())
						.addValue("partOfSpeech", name(word.getPartOfSpeech()))
						.addValue("definitionTarget", word.getDefinitionTarget())
						.addValue("exampleSentence", word.getExampleSentence())
						.addValue("exampleTranslation", word.getExampleTranslation())
						.addValue("synonyms", word.getSynonyms())
						.addValue("antonyms", word.getAntonyms())
						.addValue("wordFamily", word.getWordFamily())));
		write("""
				insert into word_meanings (word_id, language_code, value)
				select id, :language, :meaning from words where uid = :uid""",
				words.stream()
					.flatMap(word -> word.getMeanings()
						.entrySet()
						.stream()
						.map(meaning -> uid(word).addValue("language", meaning.getKey())
							.addValue("meaning", meaning.getValue()))));
		write("insert into word_labels (word_id, label_id) select id, :label from words where uid = :uid",
				words.stream().flatMap(word -> labels(word, word.getLabels())));
	}

	void addTopics(Collection<Topic> topics) {
		write("""
				insert into topics (uid, notebook_id, title, description, level, learning_status, review_stage,
				                    created_at, updated_at, version)
				values (:uid, :notebookId, :title, :description, :level, :learningStatus, :reviewStage,
				        :createdAt, :updatedAt, 0)""",
				topics.stream()
					.map(topic -> entry(topic).addValue("title", topic.getTitle())
						.addValue("description", topic.getDescription())));
		write("insert into topic_labels (topic_id, label_id) select id, :label from topics where uid = :uid",
				topics.stream().flatMap(topic -> labels(topic, topic.getLabels())));
	}

	private void write(String sql, Stream<MapSqlParameterSource> rows) {
		jdbc.batchUpdate(sql, rows.toArray(MapSqlParameterSource[]::new));
	}

	private static MapSqlParameterSource uid(Entry entry) {
		return new MapSqlParameterSource("uid", entry.getUid());
	}

	private static MapSqlParameterSource entry(Entry entry) {
		return uid(entry).addValue("notebookId", entry.getNotebookId())
			.addValue("level", name(entry.getLevel()))
			.addValue("learningStatus", entry.getLearningStatus().name())
			.addValue("reviewStage", entry.getReviewStage())
			.addValue("createdAt", Timestamp.from(entry.getCreatedAt()))
			.addValue("updatedAt", Timestamp.from(entry.getUpdatedAt()));
	}

	private static Stream<MapSqlParameterSource> labels(Entry entry, Collection<Label> labels) {
		return labels.stream().map(label -> uid(entry).addValue("label", label.getId()));
	}

	private static String name(Enum<?> value) {
		return value == null ? null : value.name();
	}

}
