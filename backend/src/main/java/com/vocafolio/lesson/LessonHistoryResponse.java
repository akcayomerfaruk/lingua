package com.vocafolio.lesson;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/** The finished lessons of a notebook's words or topics. */
final class LessonHistoryResponse {

	private LessonHistoryResponse() {
	}

	enum Mode {

		@JsonProperty("learn")
		LEARN,

		@JsonProperty("review")
		REVIEW

	}

	record Page(List<Item> items, int total, int page, int pageSize) {
	}

	record Item(long id, long entryId, String name, String level, Mode mode, Instant occurredAt) {
	}

	/** {@code sentences} is empty if the lesson itself was not kept. */
	record Detail(@JsonUnwrapped Item lesson, int recallCorrect, int recallAttempts, int mistakes, int hintsUsed,
			int answersRevealed, List<Sentence> sentences) {
	}

	/** One answer of the writing part; {@code correction} is empty if nothing had to change. */
	record Sentence(String translation, String answer, boolean accepted, String correction, String explanation) {
	}

}
