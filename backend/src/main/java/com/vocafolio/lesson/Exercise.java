package com.vocafolio.lesson;

import java.util.List;

/**
 * Translate {@code translation} into {@code sentence}.
 * @param parts the sentence matched with its translation, for hints when writing; may be empty
 * @param accepted other right orders of the same words when arranging
 */
record Exercise(String sentence, String translation, List<SentencePart> parts, List<String> accepted) {

	Exercise {
		parts = parts == null ? List.of() : List.copyOf(parts);
		accepted = accepted == null ? List.of() : List.copyOf(accepted);
	}

	/** Whether a hint contains every word of a right answer in order. */
	boolean isGivenAwayBy(String hint) {
		return Sentences.containsInOrder(hint, sentence)
				|| accepted.stream().anyMatch(answer -> Sentences.containsInOrder(hint, answer));
	}

}
