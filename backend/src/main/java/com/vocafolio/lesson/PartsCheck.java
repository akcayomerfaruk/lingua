package com.vocafolio.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import com.vocafolio.entry.EntryKind;

/**
 * Whether the parts of a sentence can serve as a hint. Every word of both languages must have its
 * place, which also shows when a translation says something else than the sentence.
 */
final class PartsCheck {

	static final int MIN = 2;

	static final int MAX = 6;

	/** Sentences from this length on need a part more, or the hint would only halve them. */
	private static final int LONGER = 5;

	/** From this length on, the beginning or the end of a word counts even without its hyphen. */
	private static final int CLEAR_PIECE = 3;

	private static final Pattern PIECE = Pattern.compile("(-?)([\\p{L}\\p{N}]+)(-?)");

	private PartsCheck() {
	}

	/**
	 * Joins a part the native language does not express, like a verb it leaves out, to the next one, or
	 * at the end to the one before.
	 */
	static List<SentencePart> joined(List<SentencePart> parts) {
		List<SentencePart> joined = new ArrayList<>();
		SentencePart waiting = null;
		for (SentencePart part : parts) {
			SentencePart whole = waiting == null ? part : together(waiting, part);
			waiting = whole.nativeWords().isEmpty() ? whole : null;
			if (waiting == null) {
				joined.add(whole);
			}
		}
		if (waiting != null) {
			joined.add(joined.isEmpty() ? waiting : together(joined.removeLast(), waiting));
		}
		return joined;
	}

	private static SentencePart together(SentencePart first, SentencePart second) {
		SentencePart verb = first.verb().isEmpty() ? second : first;
		return new SentencePart(first.words() + " " + second.words(), first.nativeWords() + second.nativeWords(),
				verb.verb(), verb.basic(), first.studied().isEmpty() ? second.studied() : first.studied());
	}

	/** What is wrong, in words for the AI; empty if nothing is. */
	static List<String> problems(DraftSentence draft, EntryKind kind, String term) {
		List<SentencePart> parts = draft.parts();
		List<String> problems = new ArrayList<>();
		int min = Sentences.tokens(draft.sentence()).size() < LONGER ? MIN : MIN + 1;
		if (parts.size() < min || parts.size() > MAX) {
			problems.add("There must be " + min + " to " + MAX + " parts.");
		}
		String joined = parts.stream().map(SentencePart::words).collect(Collectors.joining(" "));
		if (!Sentences.words(joined).equals(Sentences.words(draft.sentence()))) {
			problems.add("The words of the parts must give the sentence again: every word once and in its order.");
		}
		problems.addAll(nativeProblems(draft));
		if (parts.stream().allMatch(part -> part.studied().isEmpty())
				|| parts.stream().anyMatch(part -> !part.studied().isEmpty() && !Hint.quotes(part.words(), part.studied()))) {
			problems.add("studied must quote the studied word or structure from words, in at least one part.");
		}
		if (parts.stream()
			.anyMatch(part -> part.verb().isEmpty() != part.basic().isEmpty()
					|| !part.verb().isEmpty() && !Hint.quotes(part.words(), part.verb()))) {
			problems.add("verb must quote the verb from words, and basic must give its dictionary form; or both are empty.");
		}
		if (parts.stream().anyMatch(part -> !Sentences.spelledLike(part.basic(), draft.sentence()))) {
			problems.add("basic must be a plain dictionary form.");
		}
		if (!problems.isEmpty()) {
			return problems;
		}
		Hint hint = Hint.of(parts);
		String shown = hint.parts().stream().map(Hint.Part::text).collect(Collectors.joining(" "));
		// The title of a topic is a description, so it says nothing about the words that must stay hidden.
		if (kind == EntryKind.WORD && Sentences.containsInOrder(shown, term)) {
			problems.add("studied must cover every place where the studied word stands.");
		}
		if (hint.closed().isEmpty()) {
			problems.add("At least one part must hold other words than the studied ones.");
		}
		return problems;
	}

	private static List<String> nativeProblems(DraftSentence draft) {
		List<String> words = PIECE.matcher(nativeKey(draft.translation())).results().map(match -> match.group(2)).toList();
		List<String> left = new ArrayList<>(words);
		List<String> problems = new ArrayList<>();
		for (SentencePart part : draft.parts()) {
			List<MatchResult> pieces = PIECE.matcher(nativeKey(part.nativeWords())).results().toList();
			for (MatchResult piece : pieces) {
				if (words.stream().noneMatch(word -> covers(piece, word))) {
					problems.add("\"" + piece.group() + "\" in native_words does not stand in the translation.");
				}
				left.removeIf(word -> covers(piece, word));
			}
			if (pieces.isEmpty()) {
				problems.add("\"" + part.words() + "\" has no native_words.");
			}
		}
		if (!left.isEmpty()) {
			problems.add("No part has these words of the translation: " + String.join(", ", left) + ".");
		}
		return problems;
	}

	private static boolean covers(MatchResult piece, String word) {
		String text = piece.group(2);
		boolean clear = text.length() >= CLEAR_PIECE;
		boolean beginning = clear || !piece.group(3).isEmpty();
		boolean end = clear || !piece.group(1).isEmpty();
		return word.equals(text) || (beginning && word.startsWith(text)) || (end && word.endsWith(text));
	}

	/** Without the difference between dotted and dotless i, which lower-casing mixes up in Turkish. */
	private static String nativeKey(String text) {
		return Sentences.key(text).replace("\u0307", "").replace('ı', 'i').replace('\'', ' ');
	}

}
