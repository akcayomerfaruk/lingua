package com.lingua.lesson;

import com.lingua.common.error.ApiException;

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

	static ApiException refreshRequired() {
		return new ApiException(HttpStatus.CONFLICT, "lesson_refresh_required",
				"The entry was edited; open the lesson again to renew it");
	}

}
