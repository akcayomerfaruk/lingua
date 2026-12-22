package com.lingua.ai;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/** Repeats an unusable AI answer once, telling the model what was wrong with the first. */
public final class Attempts {

	private static final String SCHEMA_PROBLEM = "The answer did not follow the schema or its evidence was not in the text.";

	/** An answer broke a rule; the problems tell the next attempt what to fix. */
	public static class Unusable extends RuntimeException {

		private final List<String> problems;

		public Unusable(List<String> problems) {
			super("The AI answer broke a rule", null, false, false);
			this.problems = problems.isEmpty() ? List.of(SCHEMA_PROBLEM) : problems;
		}

		public Unusable() {
			this(List.of());
		}

	}

	private Attempts() {
	}

	/**
	 * Runs an attempt, and a second one if the first gave no usable answer.
	 * @param attempt gets the input, the second time with the problems of the first attempt
	 */
	public static <T> T twice(Map<String, Object> input, Function<Map<String, Object>, T> attempt) {
		List<String> problems;
		try {
			return attempt.apply(input);
		}
		catch (Unusable ex) {
			problems = ex.problems;
		}
		catch (AiException ex) {
			if (!ex.isInvalidResponse()) {
				throw ex;
			}
			problems = List.of(SCHEMA_PROBLEM);
		}
		Map<String, Object> repair = new LinkedHashMap<>(input);
		repair.put("problems_to_fix", problems);
		try {
			return attempt.apply(repair);
		}
		catch (Unusable ex) {
			throw AiException.invalidResponse();
		}
	}

}
