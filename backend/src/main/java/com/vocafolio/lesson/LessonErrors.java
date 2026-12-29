package com.vocafolio.lesson;

import com.vocafolio.common.error.ApiException;

import org.springframework.http.HttpStatus;

final class LessonErrors {

	private LessonErrors() {
	}

	static ApiException notFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "lesson_not_found", "Lesson not found");
	}

	static ApiException staleSession() {
		return new ApiException(HttpStatus.CONFLICT, "stale_session", "The lesson or its entry changed; open it again");
	}

	static ApiException invalidAction() {
		return new ApiException(HttpStatus.CONFLICT, "invalid_action", "This is not possible at this point");
	}

	static ApiException invalidAnswer(String message) {
		return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "validation_error", message);
	}

	static ApiException progressChoice(Long entryId) {
		return new ApiException(HttpStatus.CONFLICT, "study_progress_choice",
				"A lesson is half finished; choose whether to keep its progress", entryId);
	}

	static ApiException refreshRequired() {
		return new ApiException(HttpStatus.CONFLICT, "lesson_refresh_required",
				"The entry was edited; open the lesson again to renew it");
	}

}
