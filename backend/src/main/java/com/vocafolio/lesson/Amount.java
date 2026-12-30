package com.vocafolio.lesson;

/** How much material the AI is asked for. */
record Amount(boolean teaching, int examples, int arrange, int write) {

	int of(LessonDraft.Group group) {
		return switch (group) {
			case EXAMPLES -> examples;
			case ARRANGE -> arrange;
			case WRITE -> write;
		};
	}

}
