package com.vocafolio.lesson;

import jakarta.validation.constraints.AssertTrue;

/** Names one word or one topic; {@code model} is null for the default AI model. */
record OpenLessonRequest(Long wordId, Long topicId, Boolean newAttempt, String model) {

	OpenLessonRequest {
		newAttempt = newAttempt != null && newAttempt;
	}

	@AssertTrue(message = "choose one word or one topic")
	boolean isOneEntry() {
		return (wordId == null) != (topicId == null);
	}

}
