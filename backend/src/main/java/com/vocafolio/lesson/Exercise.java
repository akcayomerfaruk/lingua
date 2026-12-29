package com.vocafolio.lesson;

import java.util.List;

/** Translate {@code translation} into {@code sentence}; {@code accepted} holds other right answers. */
record Exercise(String sentence, String translation, List<String> accepted) {

	Exercise {
		accepted = accepted == null ? List.of() : List.copyOf(accepted);
	}

	/** Whether a hint contains every word of a right answer in order. */
	boolean isGivenAwayBy(String hint) {
		return Sentences.containsInOrder(hint, sentence)
				|| accepted.stream().anyMatch(answer -> Sentences.containsInOrder(hint, answer));
	}

}
