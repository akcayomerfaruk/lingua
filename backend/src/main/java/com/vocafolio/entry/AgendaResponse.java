package com.vocafolio.entry;

import java.time.LocalDate;

/** The "today" screen: what is due and what is being learned, for the user's current day. */
record AgendaResponse(LocalDate day, Group wordReview, Group topicReview, Group wordLearning, Group topicLearning) {

	/** {@code first} is null for an empty group. */
	record Group(long total, Item first) {
	}

	record Item(Long id, String name, String detail, Level level, LocalDate nextReviewDate) {
	}

}
