package com.vocafolio.entry;

import java.time.LocalDate;
import java.util.List;

/**
 * Where a word or topic stands in spaced repetition, and the only place that knows the rule.
 * Reviews come 1, 3, 7, 14 and 30 days after the previous study; after the fifth one the entry is
 * learned.
 */
record ReviewSchedule(LearningStatus status, int stage, LocalDate nextReview) {

	static final List<Integer> INTERVAL_DAYS = List.of(1, 3, 7, 14, 30);

	/** The start, or a fresh start chosen by the user. */
	static ReviewSchedule startingOver(LearningStatus status) {
		return new ReviewSchedule(status, 0, null);
	}

	/** Intervals count from the day of study, so a late review does not shorten the next pause. */
	ReviewSchedule afterStudyOn(LocalDate day) {
		return switch (status) {
			case NEW, LEARNING -> atStage(0, day);
			case REVIEWING -> isDueOn(day) ? atStage(stage + 1, day) : this;
			case LEARNED -> this;
		};
	}

	boolean isReview() {
		return status == LearningStatus.REVIEWING || status == LearningStatus.LEARNED;
	}

	private boolean isDueOn(LocalDate day) {
		return nextReview == null || !nextReview.isAfter(day);
	}

	private static ReviewSchedule atStage(int stage, LocalDate day) {
		if (stage >= INTERVAL_DAYS.size()) {
			return new ReviewSchedule(LearningStatus.LEARNED, INTERVAL_DAYS.size(), null);
		}
		return new ReviewSchedule(LearningStatus.REVIEWING, stage, day.plusDays(INTERVAL_DAYS.get(stage)));
	}

}
