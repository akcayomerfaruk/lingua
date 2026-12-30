package com.vocafolio.lesson;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;

import com.vocafolio.lesson.Judgement.Checks;
import com.vocafolio.lesson.Judgement.Focus;
import com.vocafolio.lesson.Judgement.Grammar;
import com.vocafolio.lesson.Judgement.Issue;
import com.vocafolio.lesson.Judgement.IssueKind;
import com.vocafolio.lesson.Judgement.Language;
import com.vocafolio.lesson.Judgement.Meaning;
import com.vocafolio.lesson.Judgement.Mistake;
import com.vocafolio.lesson.Judgement.Severity;
import com.vocafolio.lesson.Judgement.Verdict;

import org.junit.jupiter.api.Test;

class JudgementTests {

	private static final Checks GOOD = checks(Meaning.COMPLETE, Grammar.CORRECT, Focus.MET, Mistake.NONE);

	@Test
	void verdictMustFollowFromChecksAndIssues() {
		assertThat(judgement(GOOD, Verdict.VALID_ALTERNATIVE, "").consistent()).isTrue();
		assertThat(judgement(GOOD, Verdict.TRY_AGAIN, "").consistent()).isFalse();
		var incomplete = checks(Meaning.INCOMPLETE, Grammar.CORRECT, Focus.MET, Mistake.NONE);
		assertThat(judgement(incomplete, Verdict.VALID_ALTERNATIVE, "").consistent()).isFalse();
		assertThat(judgement(incomplete, Verdict.TRY_AGAIN, "x", issue(IssueKind.MEANING, Severity.ERROR)).consistent())
			.isTrue();
		assertThat(judgement(GOOD, Verdict.TRY_AGAIN, "x", issue(IssueKind.GRAMMAR, Severity.ERROR)).consistent())
			.isFalse();
		var unsure = checks(Meaning.UNCERTAIN, Grammar.CORRECT, Focus.MET, Mistake.NONE);
		assertThat(judgement(unsure, Verdict.CORRECT, "").consistent()).isFalse();
		assertThat(judgement(unsure, Verdict.UNCERTAIN, "").consistent()).isTrue();
	}

	@Test
	void missingPartsAreInconsistent() {
		assertThat(judgement(null, Verdict.CORRECT, "").consistent()).isFalse();
		assertThat(judgement(GOOD, null, "").withSpellingPolicy().consistent()).isFalse();
		assertThat(judgement(checks(null, Grammar.CORRECT, Focus.MET, Mistake.NONE), Verdict.CORRECT, "").consistent()).isFalse();
		assertThat(judgement(GOOD, Verdict.CORRECT, "x", issue(null, Severity.NOTE)).consistent()).isFalse();
	}

	@Test
	void capitalsAndTheFinalMarkAreNeverMistakes() {
		String answer = "Is the painting above the sofa";
		String corrected = "Is the painting above the sofa?";
		var mark = new Issue(IssueKind.SPELLING, Severity.NOTE, "", "?", "Soru işareti eksik");
		var capital = new Issue(IssueKind.GRAMMAR, Severity.ERROR, "is", "Is", "Baş harf küçük");
		var word = new Issue(IssueKind.GRAMMAR, Severity.ERROR, "painting", "the painting", "Belirteç eksik");

		var right = judgement(checks(Meaning.COMPLETE, Grammar.INCORRECT, Focus.MET, Mistake.SMALL), Verdict.TRY_AGAIN,
				corrected, mark, capital)
			.withoutMarks(answer);
		assertThat(right.verdict()).isEqualTo(Verdict.VALID_ALTERNATIVE);
		assertThat(right.consistent()).isTrue();
		assertThat(right.issues()).isEmpty();
		assertThat(right.corrected()).isEmpty();

		var wrong = judgement(checks(Meaning.INCOMPLETE, Grammar.INCORRECT, Focus.MET, Mistake.SMALL), Verdict.TRY_AGAIN,
				corrected, mark, word)
			.withoutMarks("Is painting above the sofa");
		assertThat(wrong.verdict()).isEqualTo(Verdict.TRY_AGAIN);
		assertThat(wrong.issues()).containsExactly(word);

		var lost = judgement(checks(Meaning.DIFFERENT, Grammar.CORRECT, Focus.MET, Mistake.SERIOUS), Verdict.TRY_AGAIN,
				corrected, mark);
		assertThat(lost.withoutMarks(answer).verdict()).as("the meaning still counts").isEqualTo(Verdict.TRY_AGAIN);
	}

	@Test
	void anAnswerIsJudgedAsAFinishedSentence() {
		assertThat(Sentences.framedLike("Is it here?", "is the sofa here", Locale.ENGLISH)).isEqualTo("Is the sofa here?");
		assertThat(Sentences.framedLike("Is it here?", "Is the sofa here.", Locale.ENGLISH)).isEqualTo("Is the sofa here?");
		assertThat(Sentences.framedLike("¿Está aquí?", "está allí", Locale.forLanguageTag("es"))).isEqualTo("¿Está allí?");
		assertThat(Sentences.framedLike("Evet.", "iyi", Locale.forLanguageTag("tr"))).isEqualTo("İyi.");
		assertThat(Sentences.framedLike("Is it here?", "?", Locale.ENGLISH)).isEqualTo("?");
		assertThat(Sentences.key("¿Está aquí?")).isEqualTo(Sentences.key("está aquí"));
	}

	@Test
	void harmlessSpellingSlipIsAccepted() {
		var slip = checks(Meaning.COMPLETE, Grammar.MINOR_ERROR, Focus.MET, Mistake.NONE);
		var strict = judgement(slip, Verdict.TRY_AGAIN, "Il gatto dorme.", issue(IssueKind.SPELLING, Severity.ERROR));

		var fair = strict.withSpellingPolicy();

		assertThat(fair.verdict()).isEqualTo(Verdict.VALID_ALTERNATIVE);
		assertThat(fair.issues()).extracting(Issue::severity).containsExactly(Severity.NOTE);
		assertThat(fair.consistent()).isTrue();

		var wrongWord = judgement(checks(Meaning.DIFFERENT, Grammar.CORRECT, Focus.MET, Mistake.NONE), Verdict.TRY_AGAIN, "x",
				issue(IssueKind.SPELLING, Severity.ERROR));
		assertThat(wrongWord.withSpellingPolicy().verdict()).isEqualTo(Verdict.TRY_AGAIN);
	}

	@Test
	void onlyASmallMistakeBesideTheStudiedWordIsForgiven() {
		var order = issue(IssueKind.GRAMMAR, Severity.ERROR);
		var forgiven = judgement(checks(Meaning.COMPLETE, Grammar.INCORRECT, Focus.MET, Mistake.SMALL),
				Verdict.TRY_AGAIN, "x", order).forgiving(false);
		assertThat(forgiven.verdict()).isEqualTo(Verdict.FOCUS_CORRECT);
		assertThat(forgiven.verdict().accepted()).isTrue();
		assertThat(forgiven.issues()).as("the correction is still shown").containsExactly(order);

		for (Checks checks : List.of(checks(Meaning.COMPLETE, Grammar.INCORRECT, Focus.MET, Mistake.SERIOUS),
				checks(Meaning.COMPLETE, Grammar.INCORRECT, Focus.MET, null),
				checks(Meaning.COMPLETE, Grammar.INCORRECT, Focus.MISSING, Mistake.SMALL),
				checks(Meaning.DIFFERENT, Grammar.CORRECT, Focus.MET, Mistake.SMALL))) {
			assertThat(judgement(checks, Verdict.TRY_AGAIN, "x", order).forgiving(true).verdict())
				.as(checks.toString()).isEqualTo(Verdict.TRY_AGAIN);
		}
	}

	@Test
	void severalSmallMistakesAreForgivenOnlyWhereAllowed() {
		var several = judgement(checks(Meaning.INCOMPLETE, Grammar.INCORRECT, Focus.MET, Mistake.SEVERAL),
				Verdict.TRY_AGAIN, "x", issue(IssueKind.GRAMMAR, Severity.ERROR), issue(IssueKind.MEANING, Severity.ERROR));
		assertThat(several.forgiving(true).verdict()).isEqualTo(Verdict.FOCUS_CORRECT);
		assertThat(several.forgiving(false).verdict()).isEqualTo(Verdict.TRY_AGAIN);
	}

	private static Checks checks(Meaning meaning, Grammar grammar, Focus focus, Mistake mistake) {
		return new Checks(Language.TARGET, meaning, grammar, focus, mistake);
	}

	private static Judgement judgement(Checks checks, Verdict verdict, String corrected, Issue... issues) {
		return new Judgement(checks, List.copyOf(Arrays.asList(issues)), verdict, "", corrected, "", List.of());
	}

	private static Issue issue(IssueKind kind, Severity severity) {
		return new Issue(kind, severity, "gato", "gatto", "iki t");
	}

}
