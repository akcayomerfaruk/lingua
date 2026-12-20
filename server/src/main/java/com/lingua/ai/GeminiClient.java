package com.lingua.ai;

import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Talks to Google's Gemini API. The log gets model, duration and outcome, never the key, the
 * question or the answer.
 */
@Component
@EnableConfigurationProperties(AiProperties.class)
class GeminiClient implements AiClient {

	private static final Logger log = LoggerFactory.getLogger(GeminiClient.class);

	/** Rejects the usual generation limits. */
	private static final String MODEL_WITHOUT_LIMITS = "gemini-4-hydrogen";

	private static final int MAX_OUTPUT_TOKENS = 6000;

	private final AiProperties properties;

	private final JsonMapper json;

	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

	GeminiClient(AiProperties properties, JsonMapper json) {
		this.properties = properties;
		this.json = json;
	}

	@Override
	public <T> T generate(AiRequest<T> request) {
		if (properties.apiKey().isEmpty()) {
			throw AiException.missingKey();
		}
		long start = System.nanoTime();
		String outcome = "ok";
		try {
			HttpResponse<String> response = send(request);
			requireSuccess(response);
			T answer = json.readValue(answerText(response.body()), request.type());
			if (answer == null) {
				throw AiException.invalidResponse();
			}
			return answer;
		}
		catch (JacksonException ex) {
			// The exception quotes the answer, so it is neither logged nor passed on.
			outcome = "unreadable_answer";
			throw AiException.invalidResponse();
		}
		catch (AiException ex) {
			outcome = ex.getCode();
			throw ex;
		}
		finally {
			log.info("AI call {} model={} outcome={} duration={}ms", request.operation(), request.model(), outcome,
					TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start));
		}
	}

	private HttpResponse<String> send(AiRequest<?> request) {
		var httpRequest = HttpRequest
			.newBuilder(properties.baseUrl().resolve("/v1beta/models/" + request.model() + ":generateContent"))
			.header("x-goog-api-key", properties.apiKey())
			.header("Content-Type", "application/json")
			.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body(request))))
			.build();
		var pending = http.sendAsync(httpRequest, HttpResponse.BodyHandlers.ofString());
		try {
			// HttpRequest.timeout() stops at the headers; this also covers a body that never ends.
			return pending.get(request.timeout().toMillis(), TimeUnit.MILLISECONDS);
		}
		catch (TimeoutException ex) {
			pending.cancel(true);
			throw AiException.timeout();
		}
		catch (InterruptedException ex) {
			pending.cancel(true);
			Thread.currentThread().interrupt();
			throw AiException.unavailable();
		}
		catch (ExecutionException ex) {
			if (ex.getCause() instanceof IOException) {
				throw AiException.unavailable();
			}
			throw new IllegalStateException("AI request failed", ex.getCause());
		}
	}

	private Map<String, Object> body(AiRequest<?> request) {
		Map<String, Object> generation = new LinkedHashMap<>();
		generation.put("responseMimeType", "application/json");
		generation.put("responseSchema", request.schema());
		// With the default level a lesson took 40 to 90 seconds instead of about 25.
		generation.put("thinkingConfig", Map.of("thinkingLevel", "LOW"));
		if (!MODEL_WITHOUT_LIMITS.equals(request.model())) {
			generation.put("maxOutputTokens", MAX_OUTPUT_TOKENS);
		}
		return Map.of("systemInstruction", Map.of("parts", List.of(Map.of("text", request.instruction()))),
				"contents",
				List.of(Map.of("role", "user", "parts",
						List.of(Map.of("text", json.writeValueAsString(request.input()))))),
				"generationConfig", generation);
	}

	private void requireSuccess(HttpResponse<String> response) {
		int status = response.statusCode();
		if (status == 200) {
			return;
		}
		throw switch (status) {
			case 400 -> keyRejected(response.body()) ? AiException.authenticationFailed()
					: AiException.unavailable();
			case 401 -> AiException.authenticationFailed();
			case 403, 404 -> AiException.modelNotFound();
			case 429 -> AiException.quotaExceeded();
			case 503 -> AiException.busy();
			default -> AiException.unavailable();
		};
	}

	/** Gemini reports a wrong key as 400 and names the reason in the details. */
	private boolean keyRejected(String body) {
		for (JsonNode detail : json.readTree(body).path("error").path("details")) {
			String reason = detail.path("reason").asString("");
			if (reason.equals("API_KEY_INVALID") || reason.equals("API_KEY_EXPIRED")) {
				return true;
			}
		}
		return false;
	}

	/** Empty, and therefore unreadable, when the provider blocked or cut off the answer. */
	private String answerText(String body) {
		var text = new StringBuilder();
		for (JsonNode part : json.readTree(body).path("candidates").path(0).path("content").path("parts")) {
			if (!part.path("thought").asBoolean(false)) {
				text.append(part.path("text").asString(""));
			}
		}
		return text.toString();
	}

}
