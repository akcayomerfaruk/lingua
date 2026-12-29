package com.vocafolio.lesson;

/** What the AI is asked to write, and how much of it. */
enum LessonPart {

	LESSON(true, DraftCheck.EXAMPLES, DraftCheck.EXERCISES, DraftCheck.EXERCISES),

	EXERCISES(false, 0, DraftCheck.EXERCISES, DraftCheck.EXERCISES),

	ONE_ARRANGE(false, 0, 1, 0),

	ONE_WRITE(false, 0, 0, 1);

	private final boolean teaching;

	private final int examples;

	private final int arrange;

	private final int write;

	LessonPart(boolean teaching, int examples, int arrange, int write) {
		this.teaching = teaching;
		this.examples = examples;
		this.arrange = arrange;
		this.write = write;
	}

	boolean teaching() {
		return teaching;
	}

	int examples() {
		return examples;
	}

	int arrange() {
		return arrange;
	}

	int write() {
		return write;
	}

}
