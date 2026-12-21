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

	static ApiException invalidAudio() {
		return new ApiException(HttpStatus.BAD_REQUEST, "invalid_audio", "The recording is not usable sound");
	}

	static ApiException recordingTooLarge() {
		return new ApiException(HttpStatus.CONTENT_TOO_LARGE, "invalid_audio", "The recording is too large");
	}

	static ApiException recordingLimit() {
		return new ApiException(HttpStatus.BAD_REQUEST, "recording_limit", "The practice has five recordings already");
	}

	static ApiException silent() {
		return new ApiException(HttpStatus.BAD_REQUEST, "recording_silent", "The recording is too quiet");
	}

	static ApiException referenceNotReady() {
		return new ApiException(HttpStatus.CONFLICT, "reference_not_ready", "The example was not prepared yet");
	}

	static ApiException audioLimit() {
		return new ApiException(HttpStatus.CONFLICT, "sound_audio_limit", "The practice has reached its audio limit");
	}

	static ApiException chatLimit() {
		return new ApiException(HttpStatus.BAD_REQUEST, "chat_limit", "The conversation has reached its longest size");
	}

}
