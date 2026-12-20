package com.lingua.lesson;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

/** The rules of a lesson without Spring, database or AI. */
class AttemptTests {

	private static final Exercises EXERCISES = new Exercises(exercises("Arrange"), exercises("Write"));

	private static final Judgement RIGHT = Judgement.exactAnswer();

	@Test
	void tenRightAnswersFinishAndTheLastResultStaysVisible() {
		Attempt attempt = Attempt.fresh();
		for (int i = 0; i < 10; i++) {
			attempt = attempt.next(EXERCISES);
			assertThat(attempt.stage()).isEqualTo(i < 5 ? Stage.ARRANGE : Stage.WRITE);
			assertThat(attempt.index()).isEqualTo(i % 5);
			attempt = attempt.answer("answer", RIGHT, EXERCISES.get(attempt.stage(), attempt.index()));
			assertThat(attempt.index()).isEqualTo(i % 5);
			assertThat(attempt.finished()).isEqualTo(i == 9);
		}
		assertThat(attempt.stage()).isEqualTo(Stage.WRITE);
		assertThat(attempt.recallCorrect()).isEqualTo(5);
		assertThat(attempt.next(EXERCISES).stage()).isEqualTo(Stage.DONE);
	}

	@Test
	void firstMistakeOpensASecondTryAndTheSecondShowsTheAnswer() {
		Exercise exercise = EXERCISES.arrange().getFirst();
		Attempt first = Attempt.fresh().next(EXERCISES).answer("wrong", wrong("Sıraya bak", ""), exercise);

		assertThat(first.question().open()).isTrue();
		assertThat(first.question().retry()).isEqualTo(new Question.Retry("Sıraya bak", Judgement.IssueKind.GRAMMAR));

		Attempt second = first.answer("wrong", wrong("", ""), exercise);
		assertThat(second.question().result().expected()).isEqualTo(exercise.sentence());
		assertThat(second.question().needsReplacement()).isTrue();
		assertThat(second.mistakes()).isEqualTo(2);
		assertThat(second.arranged()).isZero();
	}

	@Test
	void secondTryCanBeRightButIsNoRecall() {
		Attempt writing = writing();
		Exercise exercise = EXERCISES.write().getFirst();

		Attempt attempt = writing.answer("wrong", wrong("", ""), exercise).answer("right", RIGHT, exercise);

		assertThat(attempt.written()).isEqualTo(1);
		assertThat(attempt.recallCorrect()).isZero();
		assertThat(attempt.recallAttempts()).isEqualTo(2);
		assertThat(writing.withHint(new Hint("ipucu", List.of(), "")).answer("right", RIGHT, exercise).recallCorrect())
			.isZero();
	}

	@Test
	void cueThatGivesTheAnswerAwayIsHidden() {
		Exercise exercise = EXERCISES.write().getFirst();
		for (String cue : List.of("Şunu yaz: Write the one!", "Şöyle: my own correction")) {
			Attempt attempt = writing().answer("wrong", wrong(cue, "My own correction."), exercise);
			assertThat(attempt.question().retry().hint()).as(cue).isEmpty();
		}
	}

	@Test
	void unclearAnswerCountsForNothing() {
		Attempt writing = writing();

		Attempt attempt = writing.answer("?", Judgement.uncertain(), EXERCISES.write().getFirst());

		assertThat(attempt.question().unclear()).isTrue();
		assertThat(attempt.question().open()).isTrue();
		assertThat(attempt.mistakes() + attempt.recallAttempts()).isZero();
	}

	@Test
	void wordsToArrangeAreNeverInTheRightOrder() {
		for (int i = 0; i < 50; i++) {
			var tokens = Question.about(new Exercise("Due parole.", "iki", List.of()), Stage.ARRANGE).tokens();
			assertThat(tokens).containsExactly("parole.", "Due");
		}
	}

	private static Attempt writing() {
		Attempt attempt = Attempt.fresh().next(EXERCISES);
		while (attempt.stage() == Stage.ARRANGE) {
			attempt = attempt.answer("right", RIGHT, EXERCISES.arrange().getFirst()).next(EXERCISES);
		}
		return attempt;
	}

	private static Judgement wrong(String cue, String corrected) {
		return new Judgement(RIGHT.checks(), List.of(), Judgement.Verdict.TRY_AGAIN, "", corrected, cue);
	}

	private static List<Exercise> exercises(String name) {
		return IntStream.rangeClosed(1, 5)
			.mapToObj(i -> new Exercise(name + " one " + i, "çeviri " + i, i == 1 ? List.of("write one") : List.of()))
			.toList();
	}

}
