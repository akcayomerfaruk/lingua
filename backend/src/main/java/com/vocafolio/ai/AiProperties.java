package com.vocafolio.ai;

import java.net.URI;
import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * {@code models} lists every model a request may name; an empty {@code defaultModel} means the first.
 * Of {@code speechModels}, which read texts aloud, and {@code liveModels}, which hold spoken
 * conversations, the first is the default. {@code decisionModel} answers yes/no questions and is nobody's choice.
 */
@Validated
@ConfigurationProperties("vocafolio.ai")
record AiProperties(String apiKey, @NotNull URI baseUrl, String defaultModel, @NotEmpty List<String> models,
		@NotEmpty List<String> speechModels, @NotEmpty List<String> liveModels, @NotBlank String decisionModel, @Positive int dailyCallLimit) {

	AiProperties {
		apiKey = apiKey == null ? "" : withoutQuotes(apiKey.strip());
		defaultModel = defaultModel == null || defaultModel.isBlank() ? models.getFirst() : defaultModel.strip();
	}

	/** Quotes around a value are common in .env files but not part of the key. */
	private static String withoutQuotes(String value) {
		return value.matches("\"[^\"]*\"|'[^']*'") ? value.substring(1, value.length() - 1).strip() : value;
	}

	/** A record would otherwise print the key. */
	@Override
	public String toString() {
		return "AiProperties[defaultModel=" + defaultModel + "]";
	}

}
