package com.vocafolio.reading;

/** An AI draft broke a rule; {@code issue} tells the next attempt what to fix. */
class DraftProblem extends RuntimeException {

	DraftProblem(String issue) {
		super(issue, null, false, false);
	}

	String issue() {
		return getMessage();
	}

}
