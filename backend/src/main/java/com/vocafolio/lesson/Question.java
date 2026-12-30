package com.vocafolio.lesson;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * What happened with the question on the screen.
 * @param tokens the words to put in order; empty when writing
 * @param help {@link Help#NONE} until asked for
 * @param retry set after a first wrong answer: the second try is open
 * @param uncounted why the last answer did not count; null if it did or there was none
 * @param result null until the question is decided
 */
// Saved questions of earlier versions have fields this one no longer knows.
@JsonIgnoreProperties(ignoreUnknown = true)
record Question(UUID id, List<String> tokens, Help help, boolean revealed, Retry retry, Uncounted uncounted,
		Result result) {

	enum Uncounted {

		@JsonProperty("unclear")
		UNCLEAR,

		@JsonProperty("other_language")
		OTHER_LANGUAGE

	}

	/**
	 * A nudge only; the right answer is not shown before the second try.
	 * @param right when arranging: the words at the beginning that stand right, as positions of the given words
	 */
	record Retry(String hint, Judgement.IssueKind kind, List<Integer> right) {

		Retry {
			right = right == null ? List.of() : List.copyOf(right);
		}

	}

	/**
	 * @param expected the right sentence closest to the answer; empty for an answer without a mistake
	 * @param another the sentence the question was made from, if nothing else shows it yet
	 */
	record Result(String answer, Judgement judgement, String expected, String another) {

		Result {
			another = another == null ? "" : another;
		}

		static Result of(String answer, Judgement judgement, String expected, Exercise exercise) {
			boolean shown = Stream.of(answer, expected, judgement.corrected())
				.map(Sentences::key)
				.anyMatch(Sentences.key(exercise.sentence())::equals);
			return new Result(answer, judgement, expected, shown ? "" : exercise.sentence());
		}

		boolean accepted() {
			return judgement.verdict().accepted();
		}

	}

	Question {
		// The hints of earlier versions had no parts, so such a question starts without one.
		help = help == null || (help.hint() != null && help.hint().parts().isEmpty()) ? Help.NONE : help;
	}

	static Question about(Exercise exercise, Stage stage) {
		return new Question(UUID.randomUUID(), stage == Stage.ARRANGE ? shuffled(exercise.sentence()) : List.of(), Help.NONE,
				false, null, null, null);
	}

	/**
	 * How often help can still be asked for: when arranging, at most half of the words are given. When
	 * writing, the parts of the sentence come first and then half of them can be opened, see {@link Hint#most}.
	 */
	int helpLeft() {
		if (!tokens.isEmpty()) {
			return Math.max(0, Math.max(1, tokens.size() / 2) - help.used());
		}
		return help.hint() == null ? 1 : Math.max(0, help.hint().most() - help.opened().size());
	}

	/** An answer, a hint or the solution can still be asked for. */
	boolean open() {
		return result == null && !revealed;
	}

	/** The wrong or revealed question is asked again with another sentence. */
	boolean needsReplacement() {
		return revealed || (result != null && !result.accepted());
	}

	Question withHelp(Help help) {
		return new Question(id, tokens, help, revealed, retry, uncounted, result);
	}

	Question reveal() {
		return new Question(id, tokens, help, true, null, null, null);
	}

	Question withUncountedAnswer(Uncounted reason) {
		return new Question(id, tokens, help, revealed, retry, reason, null);
	}

	Question withRetry(Retry retry) {
		return new Question(id, tokens, help, revealed, retry, null, null);
	}

	Question withResult(Result result) {
		return new Question(id, tokens, help, revealed, null, null, result);
	}

	private static List<String> shuffled(String sentence) {
		List<String> ordered = Sentences.tokens(sentence);
		List<String> tokens = new ArrayList<>(ordered);
		Collections.shuffle(tokens);
		if (tokens.equals(ordered)) {
			Collections.rotate(tokens, 1);
		}
		return List.copyOf(tokens);
	}

}
