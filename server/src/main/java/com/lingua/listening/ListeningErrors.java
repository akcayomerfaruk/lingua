package com.lingua.listening;

import com.lingua.common.error.ApiException;

import org.springframework.http.HttpStatus;

/** The codes are the Python version's, so the frontend shows the same messages. */
final class ListeningErrors {

	private ListeningErrors() {
	}

	static ApiException notFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "not_found", "The listening was not found");
	}

	/** The listening changed since the browser last read it. */
	static ApiException stale() {
		return new ApiException(HttpStatus.CONFLICT, "stale_session", "The listening was changed in the meantime");
	}

	static ApiException completed() {
		return new ApiException(HttpStatus.CONFLICT, "session_completed", "The listening is already finished");
	}

	static ApiException alreadyGenerated() {
		return new ApiException(HttpStatus.CONFLICT, "already_generated", "The listening already has a text");
	}

	static ApiException invalidAction() {
		return new ApiException(HttpStatus.BAD_REQUEST, "invalid_action", "The listening is not ready for this");
	}

	static ApiException invalidAnswers() {
		return new ApiException(HttpStatus.BAD_REQUEST, "invalid_answers", "The answers do not fit the questions");
	}

	static ApiException answerChanged() {
		return new ApiException(HttpStatus.CONFLICT, "invalid_answers", "The question was already answered differently");
	}

	/** The AI wrote a text of the wrong length twice. */
	static ApiException durationUnmet() {
		return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "listening_duration_unmet",
				"The text did not reach the requested duration");
	}

}
