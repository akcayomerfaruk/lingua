package com.vocafolio.lesson;

/** What the AI is asked to write. */
enum LessonPart {

	LESSON(new Amount(true, DraftCheck.EXAMPLES, DraftCheck.EXERCISES, DraftCheck.EXERCISES)),

	EXERCISES(new Amount(false, 0, DraftCheck.EXERCISES, DraftCheck.EXERCISES)),

	ONE_ARRANGE(new Amount(false, 0, 1, 0)),

	ONE_WRITE(new Amount(false, 0, 0, 1));

	private final Amount amount;

	LessonPart(Amount amount) {
		this.amount = amount;
	}

	Amount amount() {
		return amount;
	}

}
