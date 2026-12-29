package com.vocafolio.lesson;

import java.util.List;

/**
 * The help taken for one question.
 * @param used how many times
 * @param placed when arranging: the words in place after the last time, as positions of the given words
 * @param hint when writing: both steps, asked for at once
 */
record Help(int used, List<Integer> placed, Hint hint) {

	Help {
		placed = placed == null ? List.of() : List.copyOf(placed);
	}

}
