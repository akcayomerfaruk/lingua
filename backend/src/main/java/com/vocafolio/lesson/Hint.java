package com.vocafolio.lesson;

import java.util.List;
import java.util.stream.IntStream;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * Help with writing a sentence: its parts in the order of the target language. The user sees what each
 * part means and opens the ones that are missing. The studied word or structure is only a gap.
 */
// Saved hints of earlier versions have no parts.
@JsonIgnoreProperties(ignoreUnknown = true)
record Hint(List<Part> parts) {

	private static final String GAP = "__";

	Hint {
		parts = parts == null ? List.of() : List.copyOf(parts);
	}

	/**
	 * @param meaning in the native language
	 * @param text in the target language; null while not opened
	 */
	record Part(String meaning, String text) {

		boolean hasGap() {
			return text.contains(GAP);
		}

		/** There is nothing to open: the part is only what the user has to remember. */
		boolean onlyGap() {
			return hasGap() && text.codePoints().noneMatch(Character::isLetterOrDigit);
		}

	}

	/** Positions of the parts that can be opened. */
	List<Integer> closed() {
		return IntStream.range(0, parts.size()).filter(i -> !parts.get(i).onlyGap()).boxed().toList();
	}

	/** At most half of the parts are given, like half of the words when arranging. */
	int most() {
		return Math.max(1, closed().size() / 2);
	}

	/** What the user may see. */
	Hint showing(List<Integer> opened) {
		return new Hint(IntStream.range(0, parts.size()).mapToObj(i -> {
			Part part = parts.get(i);
			return opened.contains(i) || part.onlyGap() ? part : new Part(part.meaning(), null);
		}).toList());
	}

}
