package com.lingua.lesson;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * What happened with the question on the screen.
 * @param tokens the words to put in order; empty when writing
 * @param hint null until asked for
 * @param retry set after a first wrong answer: the second try is open
 * @param uncounted why the last answer did not count; null if it did or there was none
 * @param result null until the question is decided
 */
// Saved questions of earlier versions have fields this one no longer knows.
@JsonIgnoreProperties(ignoreUnknown = true)
record Question(UUID id, List<String> tokens, Hint hint, boolean revealed, Retry retry, Uncounted uncounted,
		Result result) {

	enum Uncounted {

		@JsonProperty("unclear")
		UNCLEAR,

		@JsonProperty("other_language")
		OTHER_LANGUAGE

	}

	/** A nudge only; the right answer is not shown before the second try. */
	record Retry(String hint, Judgement.IssueKind kind) {
	}

	/** {@code expected} is empty for an answer without a mistake. */
	record Result(String answer, Judgement judgement, String expected) {

		boolean accepted() {
			return judgement.verdict().accepted();
		}

	}

	static Question about(Exercise exercise, Stage stage) {
		return new Question(UUID.randomUUID(), stage == Stage.ARRANGE ? shuffled(exercise.sentence()) : List.of(), null,
				false, null, null, null);
	}

	/** An answer, a hint or the solution can still be asked for. */
	boolean open() {
		return result == null && !revealed;
	}

	/** The wrong or revealed question is asked again with another sentence. */
	boolean needsReplacement() {
		return revealed || (result != null && !result.accepted());
	}

	Question withHint(Hint hint) {
		return new Question(id, tokens, hint, revealed, retry, uncounted, result);
	}

	Question reveal() {
		return new Question(id, tokens, hint, true, null, null, null);
	}

	Question withUncountedAnswer(Uncounted reason) {
		return new Question(id, tokens, hint, revealed, retry, reason, null);
	}

	Question withRetry(Retry retry) {
		return new Question(id, tokens, hint, revealed, retry, null, null);
	}

	Question withResult(Result result) {
		return new Question(id, tokens, hint, revealed, null, null, result);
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
