package com.vocafolio.suggestion;

import org.springframework.stereotype.Service;

/**
 * The fields of one chosen word sense, for modules that collect words outside the word form.
 * Uses the user's model and the same cache as the ✨ button of the form.
 */
@Service
public class SenseDetails {

	private final WordSuggester words;

	SenseDetails(WordSuggester words) {
		this.words = words;
	}

	/** {@code meaning} is the sense in the native language; {@code partOfSpeech} may be null. */
	public WordDetails details(Long userId, Long notebookId, String term, String partOfSpeech, String meaning) {
		return words.details(userId, notebookId, new SuggestionRequests.Details(term, partOfSpeech, meaning))
			.details();
	}

}
