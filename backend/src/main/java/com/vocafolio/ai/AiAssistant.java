package com.vocafolio.ai;

import java.time.Duration;

import com.vocafolio.common.WavAudio;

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

	/** @param model the voice model that spoke */
	public record Speech(WavAudio audio, String model) {
	}

	/** Reads a text aloud with the user's chosen voice model. Counts as one call. */
	public Speech speak(Long userId, String text, Duration timeout) {
		String model = preferences.speechModelFor(userId);
		limit.countCall(userId);
		return new Speech(client.speak(new SpeechRequest(model, text, timeout)), model);
	}

	/** @param token lets the browser connect once, without knowing the key */
	public record Live(String token, String model) {
	}

	/**
	 * Lets the browser hold a live conversation with the user's chosen model. Counts as one call,
	 * however long the conversation gets, and so does every reconnection.
	 */
	public Live openLive(Long userId, String instruction) {
		String model = preferences.liveModelFor(userId);
		limit.countCall(userId);
		return new Live(client.liveToken(new LiveRequest(model, instruction)), model);
	}

}
