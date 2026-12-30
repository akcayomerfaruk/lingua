package com.vocafolio.ai;

import com.vocafolio.common.error.ApiException;

import org.springframework.http.HttpStatus;

/** The provider gave no usable answer. Never carries the provider's own text. */
public class AiException extends ApiException {

	private static final String INVALID_RESPONSE = "invalid_response";

	private AiException(String code, String message) {
		super(HttpStatus.SERVICE_UNAVAILABLE, code, message);
	}

	/** The only failure that asking again in other words can fix. */
	public boolean isInvalidResponse() {
		return INVALID_RESPONSE.equals(getCode());
	}

	public static AiException invalidResponse() {
		return new AiException(INVALID_RESPONSE, "The AI answer could not be used");
	}

	static AiException missingKey() {
		return new AiException("missing_key", "No AI key is configured");
	}

	static AiException authenticationFailed() {
		return new AiException("authentication_failed", "The AI provider rejected the key");
	}

	static AiException modelNotFound() {
		return new AiException("model_not_found", "The AI model is not available");
	}

	static AiException quotaExceeded() {
		return new AiException("quota_exceeded", "The AI provider's quota is used up");
	}

	/** Too many calls within a minute; the same call works again shortly. */
	static AiException rateLimited() {
		return new AiException("provider_rate_limited", "Too many calls to the AI provider within a minute");
	}

	static AiException busy() {
		return new AiException("provider_busy", "The AI provider is busy");
	}

	static AiException timeout() {
		return new AiException("provider_timeout", "The AI provider took too long");
	}

	static AiException unavailable() {
		return new AiException("provider_unavailable", "The AI provider could not be reached");
	}

}
