package com.vocafolio.lesson;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

/** The rules of a lesson without Spring, database or AI. */
class AttemptTests {

	private static final Hint HINT = new Hint(List.of(new Hint.Part("o", "she was", null), new Hint.Part("-dığında", "when", null),
			new Hint.Part("yıkılmış", "____", null), new Hint.Part("parçalanmak", "shatter", null),
			new Hint.Part("yerde", "on the floor", null)));

	private static final Exercises EXERCISES = new Exercises(exercises("Arrange"), exercises("Write"));

	private static final Judgement RIGHT = Judgement.exactAnswer();

	@Test
	void tenRightAnswersFinishAndTheLastResultStaysVisible() {
		Attempt attempt = Attempt.fresh();
		for (int i = 0; i < 10; i++) {
			attempt = attempt.next(EXERCISES);
			assertThat(attempt.stage()).isEqualTo(i < 5 ? Stage.ARRANGE : Stage.WRITE);
			assertThat(attempt.index()).isEqualTo(i % 5);
			attempt = attempt.answer("answer", RIGHT, EXERCISES.get(attempt.stage(), attempt.index()), List.of());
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
		Attempt first = Attempt.fresh().next(EXERCISES).answer("wrong", wrong("Sıraya bak", ""), exercise, List.of());

		assertThat(first.question().open()).isTrue();
		assertThat(first.question().retry()).isEqualTo(new Question.Retry("Sıraya bak", Judgement.IssueKind.GRAMMAR, List.of()));

		Attempt second = first.answer("wrong", wrong("", ""), exercise, List.of());
		assertThat(second.question().result().expected()).isEqualTo(exercise.sentence());
		assertThat(second.question().needsReplacement()).isTrue();
		assertThat(second.mistakes()).isEqualTo(2);
		assertThat(second.arranged()).isZero();
	}

	@Test
	void secondTryCanBeRightButIsNoRecall() {
		Attempt writing = writing();
		Exercise exercise = EXERCISES.write().getFirst();

		Attempt attempt = writing.answer("wrong", wrong("", ""), exercise, List.of()).answer("right", RIGHT, exercise, List.of());

		assertThat(attempt.written()).isEqualTo(1);
		assertThat(attempt.recallCorrect()).isZero();
		assertThat(attempt.recallAttempts()).isEqualTo(2);
		assertThat(writing.withHelp(Help.NONE.showing(HINT)).answer("right", RIGHT, exercise, List.of()).recallCorrect())
			.isZero();
	}

	@Test
	void cueThatGivesTheAnswerAwayIsHidden() {
		Exercise exercise = EXERCISES.write().getFirst();
		for (String cue : List.of("Şunu yaz: Write the one!", "Şöyle: my own correction")) {
			Attempt attempt = writing().answer("wrong", wrong(cue, "My own correction."), exercise, List.of());
			assertThat(attempt.question().retry().hint()).as(cue).isEmpty();
		}
	}

	@Test
	void unclearAnswerCountsForNothing() {
		Attempt writing = writing();

		Attempt attempt = writing.answer("?", Judgement.uncertain(), EXERCISES.write().getFirst(), List.of());

		assertThat(attempt.question().uncounted()).isEqualTo(Question.Uncounted.UNCLEAR);
		assertThat(attempt.question().open()).isTrue();
		assertThat(attempt.mistakes() + attempt.recallAttempts()).isZero();
	}

	@Test
	void anAnswerInAnotherLanguageCountsForNothing() {
		Attempt attempt = writing().answer("çeviri 1", Judgement.otherLanguage(), EXERCISES.write().getFirst(), List.of());

		assertThat(attempt.question().uncounted()).isEqualTo(Question.Uncounted.OTHER_LANGUAGE);
		assertThat(attempt.question().open()).isTrue();
		assertThat(attempt.written() + attempt.mistakes() + attempt.recallAttempts()).isZero();
	}

	@Test
	void aSmallMistakeCountsAsRightAtTheSecondTry() {
		Exercise exercise = EXERCISES.arrange().getFirst();
		Judgement small = new Judgement(
				new Judgement.Checks(Judgement.Language.TARGET, Judgement.Meaning.COMPLETE,
						Judgement.Grammar.INCORRECT, Judgement.Focus.MET, Judgement.Mistake.SMALL),
				List.of(), Judgement.Verdict.TRY_AGAIN, "Sıra yanlış", "", "Sıraya bak", List.of());

		Attempt first = Attempt.fresh().next(EXERCISES).answer("wrong", small, exercise, List.of());
		assertThat(first.question().retry()).isNotNull();
		assertThat(first.arranged()).isZero();

		Attempt second = first.answer("wrong", small, exercise, List.of());
		assertThat(second.arranged()).isEqualTo(1);
		assertThat(second.mistakes()).as("only the first try").isEqualTo(1);
		assertThat(second.question().needsReplacement()).isFalse();
		assertThat(second.question().result().judgement().verdict()).isEqualTo(Judgement.Verdict.FOCUS_CORRECT);
		assertThat(second.question().result().expected()).isEqualTo(exercise.sentence());
	}

	@Test
	void severalMistakesBesideTheWordCountAsRightOnlyWhenWriting() {
		Judgement several = new Judgement(
				new Judgement.Checks(Judgement.Language.TARGET, Judgement.Meaning.COMPLETE,
						Judgement.Grammar.INCORRECT, Judgement.Focus.MET, Judgement.Mistake.SEVERAL),
				List.of(), Judgement.Verdict.TRY_AGAIN, "", "", "", List.of());

		Exercise exercise = EXERCISES.write().getFirst();
		Attempt written = writing().answer("wrong", several, exercise, List.of()).answer("wrong", several, exercise, List.of());
		assertThat(written.written()).isEqualTo(1);
		Attempt arranged = Attempt.fresh().next(EXERCISES)
			.answer("wrong", several, exercise, List.of())
			.answer("wrong", several, exercise, List.of());
		assertThat(arranged.arranged()).isZero();
	}

	@Test
	void helpCountsOncePerQuestionAndGivesAtMostHalfOfTheWords() {
		Attempt attempt = Attempt.fresh().next(new Exercises(
				List.of(new Exercise("one two three four five", "çeviri", List.of(), List.of())), List.of()));
		assertThat(attempt.question().helpLeft()).isEqualTo(2);
		attempt = attempt.withHelp(attempt.question().help().placing(List.of(0)));
		attempt = attempt.withHelp(attempt.question().help().placing(List.of(0, 1)));
		assertThat(attempt.question().helpLeft()).isZero();
		assertThat(attempt.hints()).isEqualTo(1);
		assertThat(attempt.question().help().placed()).containsExactly(0, 1);
		assertThat(Question.about(new Exercise("Due parole.", "iki", List.of(), List.of()), Stage.ARRANGE).helpLeft()).isEqualTo(1);
	}

	@Test
	void whenWritingAtMostHalfOfThePartsCanBeOpened() {
		Attempt attempt = writing();
		assertThat(attempt.question().helpLeft()).as("the parts themselves").isEqualTo(1);

		attempt = attempt.withHelp(attempt.question().help().showing(HINT));
		assertThat(attempt.question().helpLeft()).isEqualTo(2);
		attempt = attempt.withHelp(attempt.question().help().opening(3));
		attempt = attempt.withHelp(attempt.question().help().opening(1));

		assertThat(attempt.question().helpLeft()).isZero();
		assertThat(attempt.hints()).isEqualTo(1);
		assertThat(attempt.question().help().closed()).containsExactly(0, 4);
		assertThat(HINT.showing(List.of(3)).parts()).extracting(Hint.Part::text)
			.as("a part with nothing but the gap costs nothing")
			.containsExactly(null, null, "____", "shatter", null);
	}

	@Test
	void wordsToArrangeAreNeverInTheRightOrder() {
		for (int i = 0; i < 50; i++) {
			var tokens = Question.about(new Exercise("Due parole.", "iki", List.of(), List.of()), Stage.ARRANGE).tokens();
			assertThat(tokens).containsExactly("parole.", "Due");
		}
	}

	private static Attempt writing() {
		Attempt attempt = Attempt.fresh().next(EXERCISES);
		while (attempt.stage() == Stage.ARRANGE) {
			attempt = attempt.answer("right", RIGHT, EXERCISES.arrange().getFirst(), List.of()).next(EXERCISES);
		}
		return attempt;
	}

	private static Judgement wrong(String cue, String corrected) {
		return new Judgement(RIGHT.checks(), List.of(), Judgement.Verdict.TRY_AGAIN, "", corrected, cue, List.of());
	}

	private static List<Exercise> exercises(String name) {
		return IntStream.rangeClosed(1, 5)
			.mapToObj(i -> new Exercise(name + " one " + i, "çeviri " + i, List.of(), i == 1 ? List.of("write one") : List.of()))
			.toList();
	}

}
