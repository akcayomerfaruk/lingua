package com.vocafolio.lesson;

import java.text.Normalizer;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.regex.MatchResult;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class Sentences {

	private static final Pattern WORD = Pattern.compile("[\\p{L}\\p{N}]+(?:'[\\p{L}\\p{N}]+)*");

	/** What stands around the words of a sentence, such as "¿" and "?". */
	private static final Pattern FRAME = Pattern.compile("^([¿¡]*)(.*?)(\\s*[.!?。！？…]*)$", Pattern.DOTALL);

	/** Forms like "twinkle-d" or "leave/left", but also right words like "well-known". */
	private static final Pattern JOINED = Pattern.compile("[\\p{L}\\p{N}']*(?:[-/(][\\p{L}\\p{N}')]+)+");

	private Sentences() {
	}

	/** Equal for sentences that differ only in case, spacing, apostrophe style or the marks around them. */
	static String key(String sentence) {
		return Normalizer.normalize(sentence, Normalizer.Form.NFKC)
			.toLowerCase(Locale.ROOT)
			.replace('’', '\'')
			.replace('‘', '\'')
			.strip()
			.replaceAll("^[¿¡]+|[.!?。]+$", "")
			.strip()
			.replaceAll("\\s+", " ");
	}

	/** The words of {@code sentence} with the first letter and the marks around them as in {@code model}. */
	static String framedLike(String model, String sentence, Locale locale) {
		MatchResult frame = frame(model);
		String words = frame(sentence).group(2);
		if (words.isEmpty() || frame.group(2).isEmpty()) {
			return sentence;
		}
		if (Character.isUpperCase(frame.group(2).codePointAt(0))) {
			int first = words.offsetByCodePoints(0, 1);
			words = words.substring(0, first).toUpperCase(locale) + words.substring(first);
		}
		return frame.group(1) + words + frame.group(3);
	}

	private static MatchResult frame(String sentence) {
		Matcher matcher = FRAME.matcher(sentence.strip());
		matcher.matches();
		return matcher;
	}

	/** Whether every word of {@code term} begins a word of {@code text}, so that endings do not matter. */
	static boolean containsBeginnings(String text, String term) {
		List<String> words = words(text);
		return words(term).stream().allMatch(wanted -> words.stream().anyMatch(word -> word.startsWith(wanted)));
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

	/** Whether every word joined by a hyphen or a slash is written like this in {@code sentence}. */
	static boolean spelledLike(String text, String sentence) {
		String key = key(sentence);
		return JOINED.matcher(key(text)).results().map(MatchResult::group).allMatch(key::contains);
	}

	/** Whether {@code quote} stands in {@code text} exactly like this, not as a part of a longer word. */
	static boolean quotes(String text, String quote) {
		return !quote.isBlank() && Pattern
			.compile("(?<![\\p{L}\\p{N}])" + Pattern.quote(quote) + "(?![\\p{L}\\p{N}])")
			.matcher(text)
			.find();
	}

	static List<String> words(String text) {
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
