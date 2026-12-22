package com.lingua.suggestion;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonUnwrapped;

/** {@code source} is "ai" for a new answer and "cache" for an earlier one. */
final class SuggestionResponses {

	static final String AI = "ai";

	static final String CACHE = "cache";

	private SuggestionResponses() {
	}

	record Senses(List<Sense> senses, String model, String source) {
	}

	record Details(@JsonUnwrapped WordDetails details, String model, String source) {
	}

	record Topic(String description, String level, String model) {
	}

}
