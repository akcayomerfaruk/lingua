package com.vocafolio.lesson;

import java.text.Normalizer;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;

final class Sentences {

	private static final Pattern WORD = Pattern.compile("[\\p{L}\\p{N}]+(?:'[\\p{L}\\p{N}]+)*");

	private Sentences() {
	}

	/** Equal for sentences that differ only in case, spacing, apostrophe style or the final mark. */
	static String key(String sentence) {
		return Normalizer.normalize(sentence, Normalizer.Form.NFKC)
			.toLowerCase(Locale.ROOT)
			.replace('’', '\'')
			.replace('‘', '\'')
			.strip()
			.replaceAll("[.!?。]+$", "")
			.strip()
			.replaceAll("\\s+", " ");
	}

	/** Whether all words of {@code sentence} appear in {@code text} in order, even with others between. */
	static boolean containsInOrder(String text, String sentence) {
		Iterator<String> wanted = words(sentence).iterator();
		if (!wanted.hasNext()) {
			return false;
		}
		String next = wanted.next();
		for (String word : words(text)) {
			if (word.equals(next)) {
				if (!wanted.hasNext()) {
					return true;
				}
				next = wanted.next();
			}
		}
		return false;
	}

	/** Whether the parts that stand in {@code sentence} word for word come in its order; others are passed over. */
	static boolean inOrder(List<String> parts, String sentence) {
		List<String> words = words(sentence);
		int from = 0;
		for (String part : parts) {
			List<String> wanted = words(part);
			if (wanted.isEmpty() || Collections.indexOfSubList(words, wanted) < 0) {
				continue;
			}
			int next = Collections.indexOfSubList(words.subList(from, words.size()), wanted);
			if (next < 0) {
				return false;
			}
			from += next + wanted.size();
		}
		return true;
	}

	/** Whether {@code quote} stands in {@code text} exactly like this, not as a part of a longer word. */
	static boolean quotes(String text, String quote) {
		return !quote.isBlank() && Pattern
			.compile("(?<![\\p{L}\\p{N}])" + Pattern.quote(quote) + "(?![\\p{L}\\p{N}])")
			.matcher(text)
			.find();
	}

	private static List<String> words(String text) {
		return WORD.matcher(key(text)).results().map(MatchResult::group).toList();
	}

	/** A part of a sentence without its capitals and the punctuation around it. */
	static String word(String token) {
		String key = key(token);
		String bare = key.replaceAll("^[^\\p{L}\\p{N}]+|[^\\p{L}\\p{N}]+$", "");
		return bare.isEmpty() ? key : bare;
	}

	/** The parts between spaces, with their punctuation. */
	static List<String> tokens(String sentence) {
		return List.of(sentence.strip().split("\\s+"));
	}

}
