package com.vocafolio.reading;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonUnwrapped;

/** What the reading page receives. */
public final class ReadingResponses {

	private ReadingResponses() {
	}

	record Passage(String title, String passage, String level, String targetCode) {
	}

	/** A question without its answer. */
	record Question(String question, List<String> options) {

		static Question of(StoredQuestion question) {
			return new Question(question.question(), question.options());
		}

	}

	/** {@code token} is the receipt of the checked questions, answers included. */
	record Questions(List<Question> questions, String token) {
	}

	record Result(String question, List<String> options, int answer, String explanation, String evidence,
			int selected, boolean correct) {

		static Result of(StoredQuestion question, int selected) {
			return new Result(question.question(), question.options(), question.answer(), question.explanation(),
					question.evidence(), selected, selected == question.answer());
		}

	}

	/** {@code results} has a null for each question not yet checked, or is empty. */
	record Reading(UUID runId, String title, String passage, String level, Instant finishedAt,
			List<Integer> selections, List<Question> questions, List<Result> results) {
	}

	record HistoryItem(UUID runId, String title, String level, int wordCount, int questionCount,
			Integer correctCount, Instant finishedAt) {
	}

	record History(List<HistoryItem> items, int page, int totalPages) {
	}

	record Checked(Result result) {
	}

	/**
	 * {@code token} is null when the candidate cannot or need not be collected; {@code otherMeanings}
	 * are the wrong answers of the guessing step and may be empty.
	 */
	public record CandidateView(@JsonUnwrapped Candidate candidate, String token, Long existingId,
			List<String> otherMeanings) {

		CandidateView(Candidate candidate, String token, Long existingId) {
			this(candidate, token, existingId, List.of());
		}

	}

	record Saved(String kind, Long id) {
	}

	record Added(int words, int topics) {
	}

	record SaveResult(List<Saved> saved, Added added) {
	}

}
