package com.lingua.reading;

import com.lingua.common.error.ApiException;

import org.springframework.http.HttpStatus;

/** The codes are the Python version's, so the frontend shows the same messages. */
final class ReadingErrors {

	private ReadingErrors() {
	}

	/** A receipt that was changed, has expired or belongs to another notebook, or a wrong selection. */
	static ApiException invalidSelection() {
		return new ApiException(HttpStatus.BAD_REQUEST, "invalid_selection", "The selection or receipt is not valid");
	}

	static ApiException invalidAnswers() {
		return new ApiException(HttpStatus.BAD_REQUEST, "invalid_answers", "The answers do not fit the questions");
	}

	static ApiException tooShort() {
		return new ApiException(HttpStatus.BAD_REQUEST, "reading_too_short", "The text needs at least 30 words");
	}

	/** The AI wrote a text of the wrong length twice. */
	static ApiException lengthUnmet() {
		return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "reading_length_unmet",
				"The text did not reach the requested length");
	}

	static ApiException historyMissing() {
		return new ApiException(HttpStatus.NOT_FOUND, "reading_history_missing", "The reading was not found");
	}

}
