package com.lingua.ai;

import org.springframework.stereotype.Service;

/** The way other modules ask the AI: picks the model and applies the user's daily limit. */
@Service
public class AiAssistant {

	private final AiClient client;

	private final AiPreferences preferences;

	private final DailyAiLimit limit;

	AiAssistant(AiClient client, AiPreferences preferences, DailyAiLimit limit) {
		this.client = client;
		this.preferences = preferences;
		this.limit = limit;
	}

	/** A null model in the request means the user's chosen model. */
	public <T> T generate(Long userId, AiRequest<T> request) {
		String model = preferences.modelFor(userId, request.model());
		limit.countCall(userId);
		return client.generate(request.withModel(model));
	}

}
