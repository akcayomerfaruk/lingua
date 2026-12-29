package com.vocafolio.entry;

import com.vocafolio.common.error.ApiException;

import org.springframework.http.HttpStatus;

final class EntryErrors {

	private EntryErrors() {
	}

	static ApiException wordNotFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "word_not_found", "Word not found");
	}

	static ApiException topicNotFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "topic_not_found", "Topic not found");
	}

	static ApiException labelNotFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "label_not_found", "Label not found");
	}

	static ApiException labelExists() {
		return new ApiException(HttpStatus.CONFLICT, "label_exists", "A label with this name already exists");
	}

	static ApiException labelListChanged() {
		return new ApiException(HttpStatus.CONFLICT, "label_list_changed",
				"The order must contain every label exactly once");
	}

	static ApiException entryChanged() {
		return new ApiException(HttpStatus.CONFLICT, "entry_changed",
				"This record was changed elsewhere; reload it first");
	}

	static ApiException completeLearningFirst() {
		return new ApiException(HttpStatus.CONFLICT, "complete_learning_first",
				"Only a finished lesson can set this status");
	}

	static ApiException missingMeaning() {
		return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "missing_meaning",
				"A meaning in the native language is required");
	}

	static ApiException missingDescription() {
		return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "missing_description", "A description is required");
	}

	static ApiException validation(String message) {
		return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "validation_error", message);
	}

	static ApiException invalidSelection(String message) {
		return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "invalid_selection", message);
	}

}
