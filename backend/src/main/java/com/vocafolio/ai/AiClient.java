package com.vocafolio.ai;

import com.vocafolio.common.WavAudio;

/** The provider behind the AI features. Tests replace it, so they never use the network. */
public interface AiClient {

	/** Waits for the answer; callers must not hold a database transaction open. */
	<T> T generate(AiRequest<T> request);

	/** Reads a text aloud; the same rule about transactions applies. */
	WavAudio speak(SpeechRequest request);

	/** Returns a short-lived token for one live conversation; the same rule about transactions applies. */
	String liveToken(LiveRequest request);

}
