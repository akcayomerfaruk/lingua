package com.vocafolio.ai;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Repeats an unusable AI answer once, telling the model what was wrong with the first. */
public final class Attempts {

	private static final Logger log = LoggerFactory.getLogger(Attempts.class);

	private static final String PROBLEMS = "problems_to_fix";

	private static final String SCHEMA_PROBLEM = "The answer did not follow the schema or its evidence was not in the text.";

	/** An answer broke a rule; the problems tell the next attempt what to fix. */
	public static class Unusable extends RuntimeException {

		private final List<String> problems;

		/** @param problems in the AI's words, which can repeat the learner's; they are never logged */
		public Unusable(List<String> problems) {
			this("objections of the checking call", problems.isEmpty() ? List.of(SCHEMA_PROBLEM) : problems);
		}

		/** @param rule the broken rule in fixed words, written to the log */
		public Unusable(String rule) {
			this(rule, List.of(rule));
		}

		public Unusable() {
			this(SCHEMA_PROBLEM);
		}

		private Unusable(String message, List<String> problems) {
			super(message, null, false, false);
			this.problems = problems;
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
			log.info("AI answer refused, asking again: {}", ex.getMessage());
			problems = ex.problems;
		}
		catch (AiException ex) {
			if (!ex.isInvalidResponse()) {
				throw ex;
			}
			problems = List.of(SCHEMA_PROBLEM);
		}
		Map<String, Object> repair = new LinkedHashMap<>(input);
		repair.put(PROBLEMS, problems);
		try {
			return attempt.apply(repair);
		}
		catch (Unusable ex) {
			log.warn("AI answer refused twice: {}", ex.getMessage());
			throw AiException.invalidResponse();
		}
	}

	/** Whether this input belongs to the second attempt. */
	public static boolean isRepair(Map<String, Object> input) {
		return input.containsKey(PROBLEMS);
	}

}
