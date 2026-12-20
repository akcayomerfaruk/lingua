package com.lingua.lesson;

import java.util.List;

/** How the sentence is built, in the native language; {@code note} may be empty. */
record Hint(String text, List<String> steps, String note) {

	Hint {
		steps = steps == null ? List.of() : List.copyOf(steps);
		note = note == null ? "" : note;
	}

}
