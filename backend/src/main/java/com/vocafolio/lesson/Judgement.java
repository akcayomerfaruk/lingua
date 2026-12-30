package com.vocafolio.lesson;

import java.util.List;
import java.util.stream.Stream;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.vocafolio.entry.EntryKind;

/**
 * The AI's opinion of an answer. Texts are in the native language.
 * @param suggestions what the mistakes show to be worth adding to the notebook
 */
record Judgement(Checks checks, List<Issue> issues, Verdict verdict, String explanation, String corrected,
		String retryHint, List<Suggestion> suggestions) {

	Judgement {
		issues = issues == null ? List.of() : List.copyOf(issues);
		explanation = explanation == null ? "" : explanation.strip();
		corrected = corrected == null ? "" : corrected.strip();
		retryHint = retryHint == null ? "" : retryHint.strip();
		suggestions = suggestions == null ? List.of() : List.copyOf(suggestions);
	}

	enum Verdict {

		@JsonProperty("correct")
		CORRECT,

		@JsonProperty("valid_alternative")
		VALID_ALTERNATIVE,

		/** Set by {@link #forgiving}, never by the AI. */
		@JsonProperty("focus_correct")
		FOCUS_CORRECT,

		@JsonProperty("try_again")
		TRY_AGAIN,

		/** Not written in the language being learned; neither right nor wrong. */
		@JsonProperty("other_language")
		OTHER_LANGUAGE,

		@JsonProperty("uncertain")
		UNCERTAIN;

		boolean accepted() {
			return this == CORRECT || this == VALID_ALTERNATIVE || this == FOCUS_CORRECT;
		}

		/** Whether the answer changed anything in the lesson. */
		boolean counts() {
			return accepted() || this == TRY_AGAIN;
		}

	}

	/** Which language the answer is written in. */
	enum Language {

		@JsonProperty("target")
		TARGET,

		@JsonProperty("other")
		OTHER

	}

	/** The mistakes as a whole; small and several ones lie outside the studied word or structure and hide nothing. */
	enum Mistake {

		@JsonProperty("none")
		NONE,

		@JsonProperty("small")
		SMALL,

		@JsonProperty("several")
		SEVERAL,

		@JsonProperty("serious")
		SERIOUS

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

	/** {@code language} and {@code mistake} are null in answers judged before they were asked for. */
	record Checks(Language language, Meaning meaning, Grammar grammar, Focus focus, Mistake mistake) {
	}

	record Issue(IssueKind kind, Severity severity, String original, String replacement, String explanation) {

		/** The words stay the same; an issue without any words, such as something missing, is another matter. */
		private boolean onlyMarks() {
			return original != null && replacement != null && !(original + replacement).isBlank()
					&& Sentences.key(original).equals(Sentences.key(replacement));
		}

	}

	/**
	 * @param name of the entry: a word in its dictionary form, or the title of a topic
	 * @param quote the words of the right sentence that show it
	 */
	record Suggestion(EntryKind kind, String name, String quote) {

		/** The AI sometimes quotes the whole sentence for a single word. */
		Suggestion quotingTheWord(String sentence) {
			return kind == EntryKind.WORD && name != null && Sentences.quotes(sentence, name)
					? new Suggestion(kind, name, name) : this;
		}

	}

	static Judgement exactAnswer() {
		return new Judgement(
				new Checks(Language.TARGET, Meaning.COMPLETE, Grammar.CORRECT, Focus.MET, Mistake.NONE), List.of(),
				Verdict.CORRECT, "", "", "", List.of());
	}

	static Judgement uncertain() {
		return undecided(Language.TARGET, Verdict.UNCERTAIN);
	}

	static Judgement otherLanguage() {
		return undecided(Language.OTHER, Verdict.OTHER_LANGUAGE);
	}

	private static Judgement undecided(Language language, Verdict verdict) {
		return new Judgement(new Checks(language, Meaning.UNCERTAIN, Grammar.UNCERTAIN, Focus.UNCERTAIN, null),
				List.of(), verdict, "", "", "", List.of());
	}

	boolean inOtherLanguage() {
		return checks != null && checks.language() == Language.OTHER;
	}

	/**
	 * Who uses the studied word or structure rightly has learned it, even if something beside it is off.
	 * @param several whether more than one small mistake can be forgiven
	 */
	Judgement forgiving(boolean several) {
		boolean forgivable = verdict == Verdict.TRY_AGAIN
				&& (checks.mistake() == Mistake.SMALL || (several && checks.mistake() == Mistake.SEVERAL))
				&& checks.focus() == Focus.MET
				&& (checks.meaning() == Meaning.COMPLETE || checks.meaning() == Meaning.INCOMPLETE)
				&& !has(IssueKind.FOCUS);
		return forgivable
				? new Judgement(checks, issues, Verdict.FOCUS_CORRECT, explanation, corrected, "", suggestions) : this;
	}

	/** The right sentence that is closest to the answer. */
	String expected(Exercise exercise) {
		return corrected.isEmpty() ? exercise.sentence() : corrected;
	}

	Judgement withSuggestions(List<Suggestion> suggestions) {
		return new Judgement(checks, issues, verdict, explanation, corrected, retryHint, suggestions);
	}

	/**
	 * Capitals and the marks around a sentence are not judged. An answer whose correction changes nothing
	 * else is right.
	 */
	Judgement withoutMarks(String answer) {
		if (!complete()) {
			return this;
		}
		List<Issue> left = issues.stream().filter(issue -> !issue.onlyMarks()).toList();
		boolean unchanged = !corrected.isEmpty() && Sentences.key(corrected).equals(Sentences.key(answer));
		if (unchanged && left.isEmpty() && checks.meaning() == Meaning.COMPLETE && checks.focus() == Focus.MET) {
			return new Judgement(
					new Checks(checks.language(), Meaning.COMPLETE, Grammar.CORRECT, Focus.MET, Mistake.NONE), left,
					Verdict.VALID_ALTERNATIVE, "", "", "", List.of());
		}
		return new Judgement(checks, left, verdict, explanation, corrected, retryHint, suggestions);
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
				explanation, corrected, "", suggestions);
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
