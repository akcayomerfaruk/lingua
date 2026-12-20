package com.lingua.ai;

/** The provider behind the AI features. Tests replace it, so they never use the network. */
public interface AiClient {

	/** Waits for the answer; callers must not hold a database transaction open. */
	<T> T generate(AiRequest<T> request);

}
