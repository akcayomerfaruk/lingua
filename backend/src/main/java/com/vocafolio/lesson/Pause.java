package com.vocafolio.lesson;

import java.util.List;

/**
 * The daily AI limit stopped the attempt, so it goes on when the lesson is opened again.
 * @param answer what was written for the question on the screen
 * @param order the words placed for it, as positions of the given words
 */
record Pause(String answer, List<Integer> order) {

	static final Pause EMPTY = new Pause("", List.of());

	Pause {
		answer = answer == null ? "" : answer;
		order = order == null ? List.of() : List.copyOf(order);
	}

}
