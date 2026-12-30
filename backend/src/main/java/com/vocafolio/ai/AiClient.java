package com.vocafolio.ai;

import java.util.Map;

import com.vocafolio.common.WavAudio;

/** The provider behind the AI features. Tests replace it, so they never use the network. */
public interface AiClient {

	/** Waits for the answer; callers must not hold a database transaction open. */
	<T> T generate(AiRequest<T> request);

	/** Answers every question with the probability of yes; the same rule about transactions applies. */
	Map<String, Double> decide(DecisionRequest request);

	/** Reads a text aloud; the same rule about transactions applies. */
	WavAudio speak(SpeechRequest request);

	/** Returns a short-lived token for one live conversation; the same rule about transactions applies. */
	String liveToken(LiveRequest request);

}
