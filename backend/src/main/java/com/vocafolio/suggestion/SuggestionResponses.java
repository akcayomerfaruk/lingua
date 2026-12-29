package com.vocafolio.suggestion;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonUnwrapped;

/** {@code source} is "ai" for a new answer and "cache" for an earlier one. */
final class SuggestionResponses {

	static final String AI = "ai";

	static final String CACHE = "cache";

	private SuggestionResponses() {
	}

	/** {@code correctedTerm} is null if the word was spelled right; otherwise the senses are its own. */
	record Senses(String correctedTerm, List<Sense> senses, String model, String source) {
	}

	record Details(@JsonUnwrapped WordDetails details, String model, String source) {
	}

	/** {@code correctedTitle} is null if the title has no spelling mistake. */
	record Topic(String correctedTitle, String description, String level, String model) {
	}

}
