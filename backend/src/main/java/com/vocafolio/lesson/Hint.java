package com.vocafolio.lesson;

import java.util.List;

/**
 * Help with writing a sentence, shown in two steps. The studied word or structure is in neither.
 * @param words other words of the sentence in their basic form
 * @param skeleton how the sentence is built, with a gap for what is studied; null while not shown yet
 */
record Hint(List<SideWord> words, String skeleton) {

	/** The two steps. */
	static final int STEPS = 2;

	Hint {
		words = words == null ? List.of() : List.copyOf(words);
	}

	/** @param meaning in the native language */
	record SideWord(String meaning, String word) {
	}

	Hint firstStep() {
		return new Hint(words, null);
	}

}
