package com.lingua.practice;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import com.lingua.ai.AiAssistant;
import com.lingua.ai.AiException;
import com.lingua.ai.AiRequest;

import org.springframework.stereotype.Component;

/** Asks the AI for writing and chat, and repeats an unusable answer once. */
@Component
class PracticeAi {

	private static final Duration TIMEOUT = Duration.ofSeconds(25);

	/** An answer broke a rule; the problems tell the next attempt what to fix. */
	static class Unusable extends RuntimeException {

		private final List<String> problems;

		Unusable(List<String> problems) {
			super("The AI answer broke a rule", null, false, false);
			this.problems = problems;
		}

		Unusable() {
			this(List.of(PracticePrompts.SCHEMA_PROBLEM));
		}

	}

	private final AiAssistant ai;

	PracticeAi(AiAssistant ai) {
		this.ai = ai;
	}

	<T> T ask(Long userId, String model, String operation, String instruction, Map<String, Object> input,
			Map<String, Object> schema, Class<T> type) {
		T answer = ai.generate(userId, new AiRequest<>(operation, model, instruction, input, schema, type, TIMEOUT));
		if (answer == null) {
			throw new Unusable();
		}
		return answer;
	}

	/**
	 * Runs an attempt, and a second one if the first gave no usable answer.
	 * @param attempt gets the input, the second time with the problems of the first attempt
	 */
	<T> T twice(Map<String, Object> input, Function<Map<String, Object>, T> attempt) {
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
			problems = List.of(PracticePrompts.SCHEMA_PROBLEM);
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

	String hint(Long userId, String model, String operation, String instruction, Map<String, Object> source) {
		return twice(source, input -> {
			String hint = ask(userId, model, operation, instruction, input, PracticeSchemas.HINT,
					PracticeDrafts.Hint.class)
				.hint();
			if (WritingRules.blank(hint)) {
				throw new Unusable();
			}
			return hint.strip();
		});
	}

}
