package com.vocafolio.ai;

import java.time.Duration;
import java.util.Map;

/**
 * One question to the provider.
 * @param operation a fixed name for the log; never user text
 * @param model null for the default model
 * @param instruction what to do; contains no user data
 * @param input the data to work on, sent as JSON
 * @param schema JSON schema the answer must follow
 * @param type what the answer is read into
 * @param recording a WAV file the question is about, null for most questions
 */
public record AiRequest<T>(String operation, String model, String instruction, Object input,
		Map<String, Object> schema, Class<T> type, Duration timeout, byte[] recording) {

	public AiRequest(String operation, String model, String instruction, Object input, Map<String, Object> schema,
			Class<T> type, Duration timeout) {
		this(operation, model, instruction, input, schema, type, timeout, null);
	}

	AiRequest<T> withModel(String model) {
		return new AiRequest<>(operation, model, instruction, input, schema, type, timeout, recording);
	}

}
