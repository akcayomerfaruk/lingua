package com.vocafolio.lesson;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/** The rules code can check without understanding the language. */
final class DraftCheck {

	static final int EXAMPLES = 6;

	static final int EXERCISES = 5;

	static final int MAX_PATTERNS = 4;

	static final int MAX_ALTERNATIVES = 7;

	private final Map<String, String> seen = new HashMap<>();

	private static final int MAX_WORDS = 60;

	private DraftCheck(List<String> previousSentences) {
		previousSentences.forEach(sentence -> seen.put(Sentences.key(sentence), "one of previous_sentences"));
	}

	/** Returns the draft with tidied alternatives and the exercises from short to long, or rejects it. */
	static LessonDraft check(LessonDraft draft, LessonPart part, List<String> previousSentences) {
		return new DraftCheck(previousSentences).check(draft, part);
	}

	/** All sentences that do not fit, so that one repair can mend them together. */
	static List<String> wrongLengths(LessonDraft draft, WordRange words) {
		return Stream.concat(draft.arrange().stream(), draft.write().stream())
			.map(Exercise::sentence)
			.filter(sentence -> !words.admits(sentence))
			.map(sentence -> "\"" + sentence + "\" has " + Sentences.tokens(sentence).size() + " words, not "
					+ words.min() + " to " + words.max() + ".")
			.toList();
	}

	private LessonDraft check(LessonDraft draft, LessonPart part) {
		if (part.teaching()) {
			checkTeaching(draft.teaching());
		}
		requireCount("examples", draft.examples(), part.examples());
		requireCount("arrange", draft.arrange(), part.arrange());
		requireCount("write", draft.write(), part.write());
		for (int i = 0; i < draft.examples().size(); i++) {
			Example example = draft.examples().get(i);
			String path = "examples[" + i + "]";
			requireText(path + ".sentence", example.sentence(), 500);
			requireText(path + ".translation", example.translation(), 600);
			requireText(path + ".collocation", example.collocation(), 200);
			requireNew(path, example.sentence());
		}
		return new LessonDraft(part.teaching() ? draft.teaching() : null, draft.examples(),
				checked("arrange", draft.arrange()), checked("write", draft.write()));
	}

	private static void checkTeaching(Teaching teaching) {
		if (teaching == null) {
			throw new RejectedDraftException("teaching is missing.");
		}
		requireText("teaching.overview", teaching.overview(), 1000);
		if (teaching.patterns().isEmpty() || teaching.patterns().size() > MAX_PATTERNS) {
			throw new RejectedDraftException("teaching.patterns must have 1 to " + MAX_PATTERNS + " items.");
		}
		teaching.patterns().forEach(pattern -> {
			requireText("teaching.patterns.form", pattern.form(), 180);
			requireText("teaching.patterns.explanation", pattern.explanation(), 400);
		});
		requireLength("teaching.usage_note", teaching.usageNote(), 500);
		requireLength("teaching.common_mistake", teaching.commonMistake(), 500);
	}

	private List<Exercise> checked(String group, List<Exercise> exercises) {
		List<Exercise> result = new ArrayList<>();
		for (int i = 0; i < exercises.size(); i++) {
			Exercise exercise = exercises.get(i);
			String path = group + "[" + i + "]";
			requireText(path + ".sentence", exercise.sentence(), 500);
			requireText(path + ".translation", exercise.translation(), 600);
			int words = Sentences.tokens(exercise.sentence()).size();
			if (words < 2 || words > MAX_WORDS) {
				throw new RejectedDraftException(path + ".sentence must have 2 to " + MAX_WORDS + " words.");
			}
			requireNew(path, exercise.sentence());
			result.add(new Exercise(exercise.sentence().strip(), exercise.translation(), alternatives(exercise)));
		}
		result.sort(Comparator.comparingInt(exercise -> Sentences.tokens(exercise.sentence()).size()));
		return result;
	}

	/** Different from the sentence itself and from each other. */
	private static List<String> alternatives(Exercise exercise) {
		Map<String, String> byKey = new LinkedHashMap<>();
		exercise.accepted().forEach(answer -> byKey.putIfAbsent(Sentences.key(answer), answer.strip()));
		byKey.remove("");
		byKey.remove(Sentences.key(exercise.sentence()));
		return byKey.values().stream().limit(MAX_ALTERNATIVES).toList();
	}

	private void requireNew(String path, String sentence) {
		String other = seen.putIfAbsent(Sentences.key(sentence), path + ".sentence");
		if (other != null) {
			throw new RejectedDraftException(path + ".sentence repeats " + other + "; use a different sentence.");
		}
	}

	private static void requireCount(String group, List<?> items, int expected) {
		if (items.size() != expected) {
			throw new RejectedDraftException(group + " must have exactly " + expected + " items.");
		}
	}

	private static void requireText(String path, String value, int maxLength) {
		if (value == null || value.isBlank()) {
			throw new RejectedDraftException(path + " must not be empty.");
		}
		requireLength(path, value, maxLength);
	}

	private static void requireLength(String path, String value, int maxLength) {
		if (value.length() > maxLength) {
			throw new RejectedDraftException(path + " must not be longer than " + maxLength + " characters.");
		}
	}

}
