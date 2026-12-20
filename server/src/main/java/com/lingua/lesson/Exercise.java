package com.lingua.lesson;

import java.util.List;

/** Translate {@code translation} into {@code sentence}; {@code accepted} holds other right answers. */
record Exercise(String sentence, String translation, List<String> accepted) {

	Exercise {
		accepted = accepted == null ? List.of() : List.copyOf(accepted);
	}

}
