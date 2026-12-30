package com.vocafolio.lesson;

import java.util.List;
import java.util.stream.Stream;

/**
 * The help taken for one question.
 * @param used how many times
 * @param placed when arranging: the words in place after the last time, as positions of the given words
 * @param hint when writing: the parts of the sentence, asked for once
 * @param opened when writing: positions of the parts opened so far
 */
record Help(int used, List<Integer> placed, Hint hint, List<Integer> opened) {

	static final Help NONE = new Help(0, null, null, null);

	Help {
		placed = placed == null ? List.of() : List.copyOf(placed);
		opened = opened == null ? List.of() : List.copyOf(opened);
	}

	Help placing(List<Integer> words) {
		return new Help(used + 1, words, null, null);
	}

	Help showing(Hint parts) {
		return new Help(used + 1, null, parts, null);
	}

	Help opening(int part) {
		return new Help(used + 1, null, hint, Stream.concat(opened.stream(), Stream.of(part)).toList());
	}

	/** Positions of the parts that are still closed. */
	List<Integer> closed() {
		return hint.closed().stream().filter(part -> !opened.contains(part)).toList();
	}

}
