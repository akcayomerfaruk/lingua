package com.lingua.lesson;

/** How many words the sentences of the exercises should have. */
record WordRange(int min, int max) {

	/** The AI counts words only roughly, so a sentence may be a little shorter or longer. */
	private static final int SHORTER = 2;

	private static final int LONGER = 3;

	/** @param level of the studied entry, null if it has none */
	static WordRange of(String level) {
		return switch (level) {
			case "A1", "A2" -> new WordRange(4, 7);
			case "B1", "B2" -> new WordRange(6, 11);
			case "C1", "C2" -> new WordRange(9, 16);
			case null, default -> new WordRange(4, 11);
		};
	}

	/** For a sentence that takes the place of another one, so the way from short to long is kept. */
	WordRange around(String sentence) {
		int words = Math.clamp(Sentences.tokens(sentence).size(), min, max);
		return new WordRange(Math.max(min, words - 1), Math.min(max, words + 1));
	}

	boolean admits(String sentence) {
		int words = Sentences.tokens(sentence).size();
		return words >= Math.max(2, min - SHORTER) && words <= max + LONGER;
	}

}
