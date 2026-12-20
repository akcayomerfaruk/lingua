package com.lingua.ai;

import com.lingua.common.error.ApiException;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/** The way other modules ask the AI: picks the model and applies the user's daily limit. */
@Service
public class AiAssistant {

	private final AiClient client;

	private final AiProperties properties;

	private final DailyAiLimit limit;

	AiAssistant(AiClient client, AiProperties properties, DailyAiLimit limit) {
		this.client = client;
		this.properties = properties;
		this.limit = limit;
	}

	public <T> T generate(Long userId, AiRequest<T> request) {
		String model = request.model() == null ? properties.defaultModel() : request.model();
		if (!model.equals(properties.defaultModel()) && !properties.models().contains(model)) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "model_not_found", "Unknown AI model");
		}
		limit.countCall(userId);
		return client.generate(request.withModel(model));
	}

}
