package com.lingua.reading;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The rules of reading that need neither Spring nor the AI. Taken over from the Python version. */
final class ReadingRules {

	/** Texts in these languages do not separate words with spaces. */
	private static final Set<String> UNSPACED = Set.of("zh", "ja", "ko");

	private static final Pattern SPACES = Pattern.compile("(?U)\\s+");

	private static final Pattern SENTENCE_BREAK = Pattern
		.compile("(?U)(?<=[.!?。！？])\\s+(?=[A-ZÀ-ÖØ-Þ\"“«¿¡])|\\n+");

	/** Leading list marks or dashes; a quote of the sentence may leave them out. */
	private static final Pattern LEADING_MARKS = Pattern.compile("(?U)^[^\\w\"“«¿¡]+");

	private static final String END_PUNCTUATION = ".!?…。！？";

	private static final String CLOSING_QUOTES = "\"”»’」』";

	/** Turkish written without its own letters; two of these mean the text needs fixing. */
	private static final Pattern TURKISH_IN_ASCII = Pattern.compile(
			"(?U)\\b(?:icin|cumle|sozcuk|anlamina|kullanilir|secilen|secmek|ornek|satin|aliyor|sayilamayan|cogul|seklinde)\\b");

	static final int MIN_QUESTION_WORDS = 30;

	private ReadingRules() {
	}

	/** Words are what whitespace separates, as the length options promise. */
	static int wordCount(String text) {
		String stripped = text.strip();
		return stripped.isEmpty() ? 0 : SPACES.split(stripped).length;
	}

	/** For comparing names and questions: same letters, any case, any spacing. */
	static String normalize(String value) {
		String text = Normalizer.normalize(value == null ? "" : value, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
		return SPACES.matcher(text.strip()).replaceAll(" ");
	}

	static String hash(String passage) {
		try {
			return HexFormat.of()
				.formatHex(MessageDigest.getInstance("SHA-256").digest(passage.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException(ex);
		}
	}

	/** The title of an own text: its first line, shortened at a word to 72 characters. */
	static String excerptTitle(String passage) {
		String first = passage.strip().lines().findFirst().orElse("");
		String title = SPACES.matcher(first.strip()).replaceAll(" ");
		if (title.codePointCount(0, title.length()) <= 72) {
			return title;
		}
		String cut = title.substring(0, title.offsetByCodePoints(0, 72));
		int space = cut.lastIndexOf(' ');
		String shortened = space < 0 ? cut : cut.substring(0, space);
		return (shortened.codePointCount(0, shortened.length()) >= 35 ? shortened : cut) + "…";
	}

	/** The sentences of a text, and each again without leading marks; every one is a part of the text. */
	static List<String> sentences(String passage) {
		Set<String> parts = new LinkedHashSet<>();
		for (String part : SENTENCE_BREAK.split(passage)) {
			if (!part.strip().isEmpty()) {
				parts.add(part.strip());
			}
		}
		Set<String> all = new LinkedHashSet<>(parts);
		for (String part : parts) {
			all.add(LEADING_MARKS.matcher(part).replaceFirst(""));
		}
		all.remove("");
		return List.copyOf(all);
	}

	/**
	 * Where the learner selected, in Java string positions. The browser counts characters as code
	 * points, so an emoji is one character there and two here.
	 */
	record Span(int start, int end) {

		String of(String passage) {
			return passage.substring(start, end);
		}

	}

	static Span locate(String passage, String selection, int start, int end) {
		int length = passage.codePointCount(0, passage.length());
		if (start < 0 || end <= start || end > length) {
			throw ReadingErrors.invalidSelection();
		}
		Span span = new Span(passage.offsetByCodePoints(0, start), passage.offsetByCodePoints(0, end));
		if (!span.of(passage).equals(selection)) {
			throw ReadingErrors.invalidSelection();
		}
		return span;
	}

	/** The selection without the whitespace at its ends. */
	static Span trim(String passage, Span span) {
		int start = span.start();
		int end = span.end();
		while (start < end && Character.isWhitespace(passage.codePointAt(start))) {
			start += Character.charCount(passage.codePointAt(start));
		}
		while (end > start && Character.isWhitespace(passage.codePointBefore(end))) {
			end -= Character.charCount(passage.codePointBefore(end));
		}
		return new Span(start, end);
	}

	static boolean spacedWords(String targetLanguage) {
		return !UNSPACED.contains(targetLanguage);
	}

	/** Empty, without a letter or digit, or cutting a word: no unit to explain, so no AI call. */
	static boolean incomplete(String passage, Span span, String targetLanguage) {
		if (span.start() == span.end() || span.of(passage).codePoints().noneMatch(Character::isLetterOrDigit)) {
			return true;
		}
		if (!spacedWords(targetLanguage)) {
			return false;
		}
		boolean cutsStart = span.start() > 0 && Character.isLetter(passage.codePointBefore(span.start()))
				&& Character.isLetter(passage.codePointAt(span.start()));
		boolean cutsEnd = span.end() < passage.length() && Character.isLetter(passage.codePointBefore(span.end()))
				&& Character.isLetter(passage.codePointAt(span.end()));
		return cutsStart || cutsEnd;
	}

	/** The sentences that overlap the selection; the example must be one of them. */
	static List<String> touching(String passage, Span span) {
		List<String> result = new ArrayList<>();
		for (String sentence : sentences(passage)) {
			int position = passage.indexOf(sentence, Math.max(0, span.start() - sentence.length()));
			if (position >= 0 && position < span.end() && position + sentence.length() > span.start()) {
				result.add(sentence);
			}
		}
		return result;
	}

	/**
	 * Whether the selection is a whole sentence of at least three words (six characters without
	 * spaces). Its end mark counts even if the learner stopped selecting before it.
	 */
	static boolean wholeSentence(String selection, List<String> sentences, String targetLanguage) {
		String selected = stripEnd(selection, END_PUNCTUATION + CLOSING_QUOTES + " ");
		boolean longEnough = spacedWords(targetLanguage) ? wordCount(selected) >= 3
				: selected.codePointCount(0, selected.length()) >= 6;
		return longEnough && sentences.stream().anyMatch(sentence -> {
			String unquoted = stripEnd(sentence, CLOSING_QUOTES);
			return !unquoted.isEmpty() && END_PUNCTUATION.indexOf(unquoted.charAt(unquoted.length() - 1)) >= 0
					&& stripEnd(sentence, END_PUNCTUATION + CLOSING_QUOTES + " ").equals(selected);
		});
	}

	static boolean turkishInAscii(String text) {
		Matcher matcher = TURKISH_IN_ASCII.matcher(text.toLowerCase(Locale.ROOT));
		int found = 0;
		while (matcher.find()) {
			found++;
		}
		return found >= 2;
	}

	private static String stripEnd(String value, String characters) {
		int end = value.length();
		while (end > 0 && characters.indexOf(value.charAt(end - 1)) >= 0) {
			end--;
		}
		return value.substring(0, end);
	}

}
