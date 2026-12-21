package com.lingua.practice;

import com.lingua.common.error.ApiException;

import org.springframework.http.HttpStatus;

/** The codes are the Python version's, so the frontend shows the same messages. */
final class PracticeErrors {

	private PracticeErrors() {
	}

	static ApiException notFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "not_found", "The practice was not found or has expired");
	}

	/** The session changed since the browser last read it. */
	static ApiException stale() {
		return new ApiException(HttpStatus.CONFLICT, "stale_session", "The practice was changed in the meantime");
	}

	static ApiException completed() {
		return new ApiException(HttpStatus.CONFLICT, "session_completed", "The practice is already finished");
	}

	static ApiException alreadyGenerated() {
		return new ApiException(HttpStatus.CONFLICT, "already_generated", "The practice already has a task");
	}

	static ApiException invalidAction() {
		return new ApiException(HttpStatus.BAD_REQUEST, "invalid_action", "The practice has no such action");
	}

	static ApiException invalidSelection() {
		return new ApiException(HttpStatus.BAD_REQUEST, "invalid_selection", "The selection is not in the message");
	}

	static ApiException emptyText() {
		return new ApiException(HttpStatus.BAD_REQUEST, "empty_text", "There is no text yet");
	}

	static ApiException chatLimit() {
		return new ApiException(HttpStatus.BAD_REQUEST, "chat_limit", "The conversation has reached its longest size");
	}

}
