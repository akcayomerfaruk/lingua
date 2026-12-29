package com.vocafolio.practice;

import java.util.List;

/** What the AI answers. Any field may be missing; the rules check them before use. */
final class PracticeDrafts {

	private PracticeDrafts() {
	}

	record Review(Boolean valid, List<String> issues) {
	}

	/** @param valid and {@code revisionFaithful} are given by the second, checking call only */
	record WritingFeedback(String summary, List<String> strengths, List<String> improvements, String revision,
			List<PracticeState.Requirement> requirements, List<PracticeState.Correction> corrections, Boolean valid,
			String revisionFaithful) {
	}

	record Hint(String hint) {
	}

	record Reply(List<PracticeState.Note> notes, String reply) {
	}

	/** @param valid is given by the second, checking call only */
	record Analysis(String title, String summary, List<String> strengths, List<String> improvements,
			List<PracticeState.Evidence> evidence, String nextStep, Boolean valid) {
	}

}
