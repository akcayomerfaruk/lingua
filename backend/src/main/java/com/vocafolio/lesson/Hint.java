package com.vocafolio.lesson;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.IntStream;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * Help with writing a sentence: its parts in the order of the target language. The user sees what each
 * part means and opens the ones that are missing. The studied word or structure is only a gap.
 */
// Saved hints of earlier versions have no parts.
@JsonIgnoreProperties(ignoreUnknown = true)
record Hint(List<Part> parts) {

	private static final String GAP = "____";

	Hint {
		parts = parts == null ? List.of() : List.copyOf(parts);
	}

	/**
	 * @param meaning in the native language
	 * @param text in the target language; null while not opened
	 * @param gap whether the studied word belongs to this part; null in hints saved by earlier versions
	 */
	record Part(String meaning, String text, Boolean gap) {

		private boolean hasGap() {
			return text.contains("__");
		}

		/** There is nothing to open: the part is only what the user has to remember. */
		boolean onlyGap() {
			return hasGap() && text.codePoints().noneMatch(Character::isLetterOrDigit);
		}

	}

	/**
	 * Verbs are given in their basic form, because the user has to find the right one; beside other
	 * words it stands in brackets. No word of the part is left out.
	 */
	static Hint of(List<SentencePart> parts) {
		return new Hint(parts.stream()
			.map(part -> new Part(bare(part.nativeWords()), text(part), !part.studied().isEmpty()))
			.toList());
	}

	private static String text(SentencePart part) {
		String text = replaced(part.words(), part.studied(), GAP);
		if (!part.verb().isEmpty()) {
			boolean alone = Sentences.words(text).equals(Sentences.words(part.verb()));
			text = replaced(text, part.verb(), alone ? part.basic() : "(" + part.basic() + ")");
		}
		return bare(text);
	}

	/** Whether {@code quoted} really stands in {@code words}. */
	static boolean quotes(String words, String quoted) {
		return whole(quoted).matcher(words).find();
	}

	private static String replaced(String words, String quoted, String by) {
		return quoted.isEmpty() ? words : whole(quoted).matcher(words).replaceAll(Matcher.quoteReplacement(by));
	}

	private static Pattern whole(String words) {
		return Pattern.compile("(?<![\\p{L}\\p{N}])" + Pattern.quote(words) + "(?![\\p{L}\\p{N}])",
				Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
	}

	private static String bare(String text) {
		return text.replaceAll("^[\\s\\p{P}&&[^_'()\\-]]+|[\\s\\p{P}&&[^_'()\\-]]+$", "");
	}

	/** Positions of the parts that can be opened. */
	List<Integer> closed() {
		return IntStream.range(0, parts.size()).filter(i -> !parts.get(i).onlyGap()).boxed().toList();
	}

	/** Half of the parts are given, rounded down, but at least one: one of three, two of five. */
	int most() {
		return Math.max(1, closed().size() / 2);
	}

	/** What the user may see. */
	Hint showing(List<Integer> opened) {
		return new Hint(IntStream.range(0, parts.size()).mapToObj(i -> {
			Part part = parts.get(i);
			return new Part(part.meaning(), opened.contains(i) || part.onlyGap() ? part.text() : null, part.hasGap());
		}).toList());
	}

}
