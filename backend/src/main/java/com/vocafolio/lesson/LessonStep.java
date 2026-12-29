package com.vocafolio.lesson;

/**
 * The outcome of one action, ready to be saved. {@code exercise}, {@code answer} and
 * {@code judgement} are null unless something was answered.
 */
record LessonStep(Attempt attempt, Exercises exercises, Exercise exercise, String answer, Judgement judgement) {

	static LessonStep to(Attempt attempt, Exercises exercises) {
		return new LessonStep(attempt, exercises, null, null, null);
	}

}
