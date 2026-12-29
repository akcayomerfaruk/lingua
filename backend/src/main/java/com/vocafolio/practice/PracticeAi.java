package com.vocafolio.practice;

import java.time.Duration;
import java.util.Map;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.ai.Attempts;

import org.springframework.stereotype.Component;

/** Asks the AI for the practice areas. */
@Component
class PracticeAi {

	private static final Duration TIMEOUT = Duration.ofSeconds(25);

	private final AiAssistant ai;

	PracticeAi(AiAssistant ai) {
		this.ai = ai;
	}

	<T> T ask(Long userId, String model, String operation, String instruction, Map<String, Object> input,
			Map<String, Object> schema, Class<T> type) {
		return ask(userId, model, operation, instruction, input, schema, type, TIMEOUT, null);
	}

	/** @param recording a WAV file the question is about, or null */
	<T> T ask(Long userId, String model, String operation, String instruction, Map<String, Object> input,
			Map<String, Object> schema, Class<T> type, Duration timeout, byte[] recording) {
		T answer = ai.generate(userId,
				new AiRequest<>(operation, model, instruction, input, schema, type, timeout, recording));
		if (answer == null) {
			throw new Attempts.Unusable();
		}
		return answer;
	}

	String hint(Long userId, String model, String operation, String instruction, Map<String, Object> source) {
		return Attempts.twice(source, input -> {
			String hint = ask(userId, model, operation, instruction, input, PracticeSchemas.HINT,
					PracticeDrafts.Hint.class)
				.hint();
			if (WritingRules.blank(hint)) {
				throw new Attempts.Unusable();
			}
			return hint.strip();
		});
	}

}
