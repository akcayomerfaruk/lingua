package com.lingua.lesson;

import java.util.List;
import java.util.stream.Stream;

import com.fasterxml.jackson.annotation.JsonProperty;

/** The AI's opinion of an answer. Texts are in the native language. */
record Judgement(Checks checks, List<Issue> issues, Verdict verdict, String explanation, String corrected,
		String retryHint) {

	Judgement {
		issues = issues == null ? List.of() : List.copyOf(issues);
		explanation = explanation == null ? "" : explanation.strip();
		corrected = corrected == null ? "" : corrected.strip();
		retryHint = retryHint == null ? "" : retryHint.strip();
	}

	enum Verdict {

		@JsonProperty("correct")
		CORRECT,

		@JsonProperty("valid_alternative")
		VALID_ALTERNATIVE,

		@JsonProperty("try_again")
		TRY_AGAIN,

		@JsonProperty("uncertain")
		UNCERTAIN;

		boolean accepted() {
			return this == CORRECT || this == VALID_ALTERNATIVE;
		}

	}

	enum Meaning {

		@JsonProperty("complete")
		COMPLETE,

		@JsonProperty("incomplete")
		INCOMPLETE,

		@JsonProperty("different")
		DIFFERENT,

		@JsonProperty("uncertain")
		UNCERTAIN

	}

	enum Grammar {

		@JsonProperty("correct")
		CORRECT,

		@JsonProperty("minor_error")
		MINOR_ERROR,

		@JsonProperty("incorrect")
		INCORRECT,

		@JsonProperty("uncertain")
		UNCERTAIN

	}

	/** Whether the answer uses the word or structure being studied. */
	enum Focus {

		@JsonProperty("met")
		MET,

		@JsonProperty("missing")
		MISSING,

		@JsonProperty("uncertain")
		UNCERTAIN

	}

	enum IssueKind {

		@JsonProperty("meaning")
		MEANING,

		@JsonProperty("grammar")
		GRAMMAR,

		@JsonProperty("spelling")
		SPELLING,

		@JsonProperty("focus")
		FOCUS

	}

	enum Severity {

		@JsonProperty("note")
		NOTE,

		@JsonProperty("error")
		ERROR

	}

	record Checks(Meaning meaning, Grammar grammar, Focus focus) {
	}

	record Issue(IssueKind kind, Severity severity, String original, String replacement, String explanation) {
	}

	static Judgement exactAnswer() {
		return new Judgement(new Checks(Meaning.COMPLETE, Grammar.CORRECT, Focus.MET), List.of(), Verdict.CORRECT, "",
				"", "");
	}

	static Judgement uncertain() {
		return new Judgement(new Checks(Meaning.UNCERTAIN, Grammar.UNCERTAIN, Focus.UNCERTAIN), List.of(),
				Verdict.UNCERTAIN, "", "", "");
	}

	/** A spelling slip that changes neither meaning nor grammar never costs a point. */
	Judgement withSpellingPolicy() {
		boolean onlySpelling = complete() && verdict != Verdict.UNCERTAIN && checks.meaning() == Meaning.COMPLETE
				&& checks.focus() == Focus.MET
				&& (checks.grammar() == Grammar.CORRECT || checks.grammar() == Grammar.MINOR_ERROR)
				&& !corrected.isEmpty() && !issues.isEmpty()
				&& issues.stream().allMatch(issue -> issue.kind() == IssueKind.SPELLING);
		if (!onlySpelling) {
			return this;
		}
		List<Issue> notes = issues.stream()
			.map(issue -> new Issue(issue.kind(), Severity.NOTE, issue.original(), issue.replacement(),
					issue.explanation()))
			.toList();
		return new Judgement(checks, notes, verdict == Verdict.CORRECT ? verdict : Verdict.VALID_ALTERNATIVE,
				explanation, corrected, "");
	}

	/** False if fields are missing or the verdict does not follow from the checks and issues. */
	boolean consistent() {
		if (!complete()) {
			return false;
		}
		if (checks.meaning() == Meaning.UNCERTAIN || checks.grammar() == Grammar.UNCERTAIN
				|| checks.focus() == Focus.UNCERTAIN) {
			return verdict == Verdict.UNCERTAIN;
		}
		if ((has(IssueKind.MEANING) && checks.meaning() == Meaning.COMPLETE)
				|| (has(IssueKind.FOCUS) && checks.focus() == Focus.MET)
				|| (has(IssueKind.GRAMMAR) && checks.grammar() == Grammar.CORRECT)) {
			return false;
		}
		boolean wrong = checks.meaning() != Meaning.COMPLETE || checks.grammar() == Grammar.INCORRECT
				|| checks.focus() != Focus.MET || issues.stream().anyMatch(issue -> issue.severity() == Severity.ERROR);
		if (wrong) {
			return verdict == Verdict.TRY_AGAIN;
		}
		if ((checks.grammar() == Grammar.MINOR_ERROR && !has(IssueKind.SPELLING))
				|| (!issues.isEmpty() && corrected.isEmpty())) {
			return false;
		}
		return verdict.accepted();
	}

	private boolean complete() {
		return verdict != null && checks != null
				&& Stream.of(checks.meaning(), checks.grammar(), checks.focus()).allMatch(check -> check != null)
				&& issues.stream()
					.allMatch(issue -> issue.kind() != null && issue.severity() != null && issue.explanation() != null);
	}

	private boolean has(IssueKind kind) {
		return issues.stream().anyMatch(issue -> issue.kind() == kind);
	}

}
