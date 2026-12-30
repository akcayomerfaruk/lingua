package com.vocafolio.lesson;

import java.util.List;

/**
 * One run through a lesson: five sentences to arrange, then five to write. Every method returns the
 * next state; nothing here calls the AI or the database.
 * @param arranged right answers in the first part
 * @param written right answers in the second part
 * @param hints questions that took help
 * @param recallCorrect sentences written right at the first try without a hint
 * @param recallAttempts judged answers in the second part
 * @param repeated the same questions were already worked on before a restart
 * @param question null while reading and after the end
 */
record Attempt(Stage stage, int arranged, int written, int mistakes, int hints, int reveals, int recallCorrect,
		int recallAttempts, boolean repeated, Question question) {

	private static final int GOAL = DraftCheck.EXERCISES;

	static Attempt fresh() {
		return new Attempt(Stage.LEARN, 0, 0, 0, 0, 0, 0, 0, false, null);
	}

	Attempt restart() {
		return new Attempt(Stage.LEARN, 0, 0, 0, 0, 0, 0, 0, !untouched(), null);
	}

	/** True from the tenth right answer on, even while its result is still on the screen. */
	boolean finished() {
		return arranged == GOAL && written == GOAL;
	}

	/** There is progress that an edit of the entry could destroy. */
	boolean active() {
		return (stage == Stage.ARRANGE || stage == Stage.WRITE) && !finished();
	}

	/** Nobody has worked on these questions yet, so they can serve the next attempt. */
	boolean untouched() {
		return !repeated && arranged + written + mistakes + hints + reveals == 0;
	}

	/** The question on the screen is the same and still waits for an answer. */
	boolean sameOpenQuestion(Attempt other) {
		return question != null && other.question != null && question.id().equals(other.question.id())
				&& other.question.open();
	}

	/** Position of the current question within its part. */
	int index() {
		int right = stage == Stage.ARRANGE ? arranged : written;
		return question != null && question.result() != null && question.result().accepted() ? right - 1 : right;
	}

	/** Asks the next question; after the tenth right answer the lesson is done. */
	Attempt next(Exercises exercises) {
		if (finished()) {
			return at(Stage.DONE, null);
		}
		Stage next = arranged == GOAL ? Stage.WRITE : Stage.ARRANGE;
		return at(next, Question.about(exercises.get(next, next == Stage.WRITE ? written : arranged), next));
	}

	/** A question counts once, however much help it took. */
	Attempt withHelp(Help help) {
		return new Attempt(stage, arranged, written, mistakes, hints + (question.help().used() == 0 ? 1 : 0), reveals,
				recallCorrect, recallAttempts, repeated, question.withHelp(help));
	}

	Attempt reveal() {
		return new Attempt(stage, arranged, written, mistakes, hints, reveals + 1, recallCorrect, recallAttempts,
				repeated, question.reveal());
	}

	/** @param right the words that stand right at the beginning of an arranged answer */
	Attempt answer(String answer, Judgement judgement, Exercise exercise, List<Integer> right) {
		if (judgement.verdict() == Judgement.Verdict.UNCERTAIN) {
			return at(stage, question.withUncountedAnswer(Question.Uncounted.UNCLEAR));
		}
		if (judgement.verdict() == Judgement.Verdict.OTHER_LANGUAGE) {
			return at(stage, question.withUncountedAnswer(Question.Uncounted.OTHER_LANGUAGE));
		}
		boolean writing = stage == Stage.WRITE;
		boolean firstTry = question.retry() == null;
		// The first try leaves the chance to find even a small mistake. When arranging, all words were given,
		// so several misplaced ones mean that the sentence was not understood.
		Judgement decision = firstTry ? judgement : judgement.forgiving(writing);
		boolean accepted = decision.verdict().accepted();
		Question answered;
		if (accepted && decision == judgement) {
			answered = question.withResult(Question.Result.of(answer, judgement, "", exercise));
		}
		else if (!accepted && firstTry) {
			answered = question.withRetry(retry(judgement, exercise, right));
		}
		else {
			answered = question.withResult(Question.Result.of(answer, decision, judgement.expected(exercise), exercise));
		}
		return new Attempt(stage, arranged + (accepted && !writing ? 1 : 0),
				written + (accepted && writing ? 1 : 0), mistakes + (accepted ? 0 : 1), hints, reveals,
				recallCorrect + (accepted && writing && firstTry && question.help().used() == 0 ? 1 : 0),
				recallAttempts + (writing ? 1 : 0), repeated, answered);
	}

	private Question.Retry retry(Judgement judgement, Exercise exercise, List<Integer> right) {
		String hint = judgement.retryHint();
		if (exercise.isGivenAwayBy(hint) || Sentences.containsInOrder(hint, judgement.corrected())) {
			hint = "";
		}
		return new Question.Retry(hint,
				judgement.issues()
					.stream()
					.filter(issue -> issue.severity() == Judgement.Severity.ERROR)
					.map(Judgement.Issue::kind)
					.findFirst()
					.orElse(stage == Stage.ARRANGE ? Judgement.IssueKind.GRAMMAR : Judgement.IssueKind.MEANING),
				right);
	}

	private Attempt at(Stage stage, Question question) {
		return new Attempt(stage, arranged, written, mistakes, hints, reveals, recallCorrect, recallAttempts, repeated,
				question);
	}

}
