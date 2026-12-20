package com.lingua.lesson;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import java.util.List;

import com.lingua.lesson.Judgement.Checks;
import com.lingua.lesson.Judgement.Focus;
import com.lingua.lesson.Judgement.Grammar;
import com.lingua.lesson.Judgement.Issue;
import com.lingua.lesson.Judgement.IssueKind;
import com.lingua.lesson.Judgement.Meaning;
import com.lingua.lesson.Judgement.Severity;
import com.lingua.lesson.Judgement.Verdict;

import org.junit.jupiter.api.Test;

class JudgementTests {

	private static final Checks GOOD = new Checks(Meaning.COMPLETE, Grammar.CORRECT, Focus.MET);

	@Test
	void verdictMustFollowFromChecksAndIssues() {
		assertThat(judgement(GOOD, Verdict.VALID_ALTERNATIVE, "").consistent()).isTrue();
		assertThat(judgement(GOOD, Verdict.TRY_AGAIN, "").consistent()).isFalse();
		var incomplete = new Checks(Meaning.INCOMPLETE, Grammar.CORRECT, Focus.MET);
		assertThat(judgement(incomplete, Verdict.VALID_ALTERNATIVE, "").consistent()).isFalse();
		assertThat(judgement(incomplete, Verdict.TRY_AGAIN, "x", issue(IssueKind.MEANING, Severity.ERROR)).consistent())
			.isTrue();
		assertThat(judgement(GOOD, Verdict.TRY_AGAIN, "x", issue(IssueKind.GRAMMAR, Severity.ERROR)).consistent())
			.isFalse();
		var unsure = new Checks(Meaning.UNCERTAIN, Grammar.CORRECT, Focus.MET);
		assertThat(judgement(unsure, Verdict.CORRECT, "").consistent()).isFalse();
		assertThat(judgement(unsure, Verdict.UNCERTAIN, "").consistent()).isTrue();
	}

	@Test
	void missingPartsAreInconsistent() {
		assertThat(judgement(null, Verdict.CORRECT, "").consistent()).isFalse();
		assertThat(judgement(GOOD, null, "").withSpellingPolicy().consistent()).isFalse();
		assertThat(judgement(new Checks(null, Grammar.CORRECT, Focus.MET), Verdict.CORRECT, "").consistent()).isFalse();
		assertThat(judgement(GOOD, Verdict.CORRECT, "x", issue(null, Severity.NOTE)).consistent()).isFalse();
	}

	@Test
	void harmlessSpellingSlipIsAccepted() {
		var slip = new Checks(Meaning.COMPLETE, Grammar.MINOR_ERROR, Focus.MET);
		var strict = judgement(slip, Verdict.TRY_AGAIN, "Il gatto dorme.", issue(IssueKind.SPELLING, Severity.ERROR));

		var fair = strict.withSpellingPolicy();

		assertThat(fair.verdict()).isEqualTo(Verdict.VALID_ALTERNATIVE);
		assertThat(fair.issues()).extracting(Issue::severity).containsExactly(Severity.NOTE);
		assertThat(fair.consistent()).isTrue();

		var wrongWord = judgement(new Checks(Meaning.DIFFERENT, Grammar.CORRECT, Focus.MET), Verdict.TRY_AGAIN, "x",
				issue(IssueKind.SPELLING, Severity.ERROR));
		assertThat(wrongWord.withSpellingPolicy().verdict()).isEqualTo(Verdict.TRY_AGAIN);
	}

	private static Judgement judgement(Checks checks, Verdict verdict, String corrected, Issue... issues) {
		return new Judgement(checks, List.copyOf(Arrays.asList(issues)), verdict, "", corrected, "");
	}

	private static Issue issue(IssueKind kind, Severity severity) {
		return new Issue(kind, severity, "gato", "gatto", "iki t");
	}

}
