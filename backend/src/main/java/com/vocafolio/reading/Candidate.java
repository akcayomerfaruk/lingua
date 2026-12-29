package com.vocafolio.reading;

import java.util.Map;

import com.vocafolio.suggestion.WordDetails;

/**
 * An entry the learner may collect from a text: a word, a phrase or a topic. It travels in a
 * receipt until it is saved. {@code meanings} is keyed by language code and empty for a topic;
 * {@code details} is filled by {@code prepare}, for words only.
 * @param reason why an unreliable selection cannot become an entry; empty when reliable
 * @param refreshExample the term was edited, so the example of the text no longer shows it
 */
record Candidate(String explanation, String kind, boolean reliable, String term, String meaning,
		String partOfSpeech, String level, String description, String example, String translation,
		Map<String, String> meanings, String usage, String reason, WordDetails details, boolean prepared,
		boolean refreshExample) {

	static final String TOPIC = "topic";

	static final String PHRASE = "phrase";

	boolean topicKind() {
		return TOPIC.equals(kind);
	}

	/** The topic's description as saved: the explanation, then the example and its translation. */
	String savedDescription() {
		return description + "\n\n" + example + "\n" + translation;
	}

	/** Guidance for a selection that cuts a word or holds no letters; no AI was asked. */
	static Candidate incomplete(String kind) {
		return new Candidate("", kind == null ? "word" : kind, false, "", "", "", "", "", "", "", Map.of(), "",
				"incomplete_selection", null, false, false);
	}

	Candidate withEntry(String term, String meaning, String description, String level) {
		return new Candidate(explanation, kind, reliable, term, meaning, partOfSpeech, level, description, example,
				translation, meanings, usage, reason, details, prepared, refreshExample);
	}

	Candidate withMeanings(Map<String, String> meanings) {
		return new Candidate(explanation, kind, reliable, term, meaning, partOfSpeech, level, description, example,
				translation, meanings, usage, reason, details, prepared, refreshExample);
	}

	Candidate withRefreshExample(boolean refresh) {
		return new Candidate(explanation, kind, reliable, term, meaning, partOfSpeech, level, description, example,
				translation, meanings, usage, reason, details, prepared, refresh);
	}

	Candidate prepared(String example, String translation, String level, WordDetails details) {
		return new Candidate(explanation, kind, reliable, term, meaning, partOfSpeech, level, description, example,
				translation, meanings, usage, reason, details, true, false);
	}

	Candidate withLevel(String level) {
		WordDetails changed = details == null ? null
				: new WordDetails(details.partOfSpeech(), details.phonetic(), details.phoneticNative(),
						details.pronunciationNoteNative(), level, details.definitionTarget(),
						details.exampleSentence(), details.exampleTranslation(), details.synonyms(),
						details.antonyms(), details.wordFamily());
		return new Candidate(explanation, kind, reliable, term, meaning, partOfSpeech, level, description, example,
				translation, meanings, usage, reason, changed, prepared, refreshExample);
	}

}
