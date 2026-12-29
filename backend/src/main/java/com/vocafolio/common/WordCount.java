package com.vocafolio.common;

import java.util.regex.Pattern;

/** Counts words the way the pages do: a word is what whitespace separates. */
public final class WordCount {

	private static final Pattern SPACES = Pattern.compile("(?U)\\s+");

	private WordCount() {
	}

	public static int of(String text) {
		String stripped = text == null ? "" : text.strip();
		return stripped.isEmpty() ? 0 : SPACES.split(stripped).length;
	}

}
