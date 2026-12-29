package com.vocafolio.lesson;

import java.util.List;
import java.util.stream.IntStream;

/** How many words the sentences of the exercises should have. */
record WordRange(int min, int max) {

	/** The AI counts words only roughly, so a sentence may be a little shorter or longer. */
	private static final int SHORTER = 1;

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

	/** A length for each of the sentences, from short to long. */
	List<Integer> lengths(int sentences) {
		return sentences == 1 ? List.of((min + max) / 2)
				: IntStream.range(0, sentences)
					.mapToObj(i -> min + Math.round((max - min) * i / (sentences - 1f)))
					.toList();
	}

	boolean admits(String sentence) {
		int words = Sentences.tokens(sentence).size();
		return words >= Math.max(2, min - SHORTER) && words <= max + LONGER;
	}

}
