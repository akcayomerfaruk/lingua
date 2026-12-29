package com.vocafolio.entry;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

/** Plain unit tests: no Spring, no database. */
class ReviewScheduleTests {

	private static final LocalDate DAY = LocalDate.of(2026, 1, 1);

	@ParameterizedTest
	@EnumSource(names = { "NEW", "LEARNING" })
	void firstLessonPlansAReviewForTomorrow(LearningStatus status) {
		assertThat(ReviewSchedule.startingOver(status).afterStudyOn(DAY))
			.isEqualTo(new ReviewSchedule(LearningStatus.REVIEWING, 0, DAY.plusDays(1)));
	}

	@Test
	void fiveReviewsOnTimeMakeAnEntryLearned() {
		var schedule = ReviewSchedule.startingOver(LearningStatus.NEW).afterStudyOn(DAY);
		List<Long> reviewDays = new ArrayList<>();
		while (schedule.status() != LearningStatus.LEARNED) {
			reviewDays.add(ChronoUnit.DAYS.between(DAY, schedule.nextReview()));
			schedule = schedule.afterStudyOn(schedule.nextReview());
		}

		assertThat(reviewDays).containsExactly(1L, 4L, 11L, 25L, 55L);
		assertThat(schedule).isEqualTo(new ReviewSchedule(LearningStatus.LEARNED, 5, null));
	}

	@Test
	void lateReviewCountsFromTheDayItWasDone() {
		var due = new ReviewSchedule(LearningStatus.REVIEWING, 1, DAY);

		assertThat(due.afterStudyOn(DAY.plusDays(5)))
			.isEqualTo(new ReviewSchedule(LearningStatus.REVIEWING, 2, DAY.plusDays(12)));
	}

	@Test
	void earlyReviewChangesNothing() {
		var planned = new ReviewSchedule(LearningStatus.REVIEWING, 1, DAY);

		assertThat(planned.afterStudyOn(DAY.minusDays(1))).isEqualTo(planned);
	}

	@Test
	void studyingALearnedEntryChangesNothing() {
		var learned = new ReviewSchedule(LearningStatus.LEARNED, 5, null);

		assertThat(learned.afterStudyOn(DAY)).isEqualTo(learned);
	}

}
