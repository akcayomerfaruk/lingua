package com.vocafolio.lesson;

import java.util.List;
import java.util.UUID;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * @param requestId chosen by the client; sending the same one again changes nothing
 * @param version the lesson version on the user's screen
 * @param answer the written sentence
 * @param tokenOrder positions of the given words in the order the user chose; for a hint only those
 * already placed
 * @param part position of the sentence part a hint should open when writing; without it the next one
 */
record LessonActionRequest(@NotNull UUID requestId, @NotNull Long version, @NotNull LessonAction action,
		@Size(max = 1000) String answer, @Size(max = 60) List<@NotNull Integer> tokenOrder, Integer part,
		String model) {
}
