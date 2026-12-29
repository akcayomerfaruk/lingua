package com.vocafolio.lesson;

import java.util.List;

/** The material breaks a rule. The problems are sent back to the AI, so they are written for it. */
class RejectedDraftException extends RuntimeException {

	private final List<String> problems;

	RejectedDraftException(List<String> problems) {
		super("Lesson material was rejected");
		this.problems = List.copyOf(problems);
	}

	RejectedDraftException(String problem) {
		this(List.of(problem));
	}

	List<String> getProblems() {
		return problems;
	}

}
