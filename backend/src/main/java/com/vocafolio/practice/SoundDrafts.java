package com.vocafolio.practice;

import java.util.List;

/** What the AI answers for shadowing and pronunciation, before it is checked. */
final class SoundDrafts {

	private SoundDrafts() {
	}

	record Review(Boolean valid, List<String> issues) {
	}

	record Observation(String quote, String explanation, String practice) {
	}

	/** @param valid only from the second listening */
	record Reviewed(String status, String summary, String transcript, List<Observation> observations, String nextStep,
			Boolean valid) {
	}

	/**
	 * The review stored with a recording.
	 * @param scope says that the recording itself was heard, not a transcript of it
	 * @param policy the version of the rules it was made by
	 */
	record Analysis(String status, String summary, String transcript, List<Observation> observations, String nextStep,
			String model, String scope, String reference, Integer policy) {

		static final int POLICY = 1;

		boolean madeBy(String model) {
			return policy != null && policy == POLICY && model.equals(this.model);
		}

	}

}
