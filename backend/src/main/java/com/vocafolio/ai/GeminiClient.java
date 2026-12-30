package com.vocafolio.ai;

import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.Function;

import com.vocafolio.common.WavAudio;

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

	/** Count their thinking as output, so a low limit would cut the answer off. */
	private static final Set<String> MODELS_WITHOUT_LIMITS = Set.of("gemini-4-hydrogen", "gemini-helium");

	private static final int MAX_OUTPUT_TOKENS = 6000;

	/** The provider's name for a yes/no question and for the probability of yes in its answer. */
	private static final String YES_NO = "noul";

	private static final String VOICE = "Kore";

	/** The rate of samples that come without a WAV header. */
	private static final int PCM_RATE = 24000;

	/** About ten minutes. */
	private static final int MAX_AUDIO_BYTES = 30_000_000;

	/** Pauses before asking a busy model again. Longer texts take several calls, so one refusal must not end them. */
	private static final List<Duration> BUSY_PAUSES = List.of(Duration.ofSeconds(1), Duration.ofSeconds(3));

	/** The longest wait for the provider's limit per minute; it comes on top of the timeout. */
	private static final Duration LONGEST_LIMIT_PAUSE = Duration.ofSeconds(35);

	private static final Duration LIMIT_MARGIN = Duration.ofMillis(500);

	private static final Duration TOKEN_TIMEOUT = Duration.ofSeconds(25);

	/** How soon a conversation must begin with its token, and how long it may last. */
	private static final Duration TOKEN_START = Duration.ofMinutes(1);

	private static final Duration TOKEN_LIFE = Duration.ofMinutes(30);

	private final AiProperties properties;

	private final JsonMapper json;

	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

	GeminiClient(AiProperties properties, JsonMapper json) {
		this.properties = properties;
		this.json = json;
	}

	@Override
	public <T> T generate(AiRequest<T> request) {
		return call(request.operation(), request.model(), generation(request.model()), body(request), request.timeout(), response -> {
			T answer = json.readValue(answerText(response), request.type());
			if (answer == null) {
				throw AiException.invalidResponse();
			}
			return answer;
		});
	}

	@Override
	public WavAudio speak(SpeechRequest request) {
		Map<String, Object> body = Map.of("contents",
				List.of(Map.of("role", "user", "parts",
						List.of(Map.of("text", request.text(), "speech_metadata", Map.of("style", "clear and natural"))))),
				"generationConfig", Map.of("responseModalities", List.of("AUDIO"), "speechConfig",
						Map.of("voiceConfig", Map.of("voice", VOICE))));
		return call("speech", request.model(), generation(request.model()), body, request.timeout(), this::audio);
	}

	@Override
	public Map<String, Double> decide(DecisionRequest request) {
		Map<String, Object> questions = new LinkedHashMap<>();
		request.questions().forEach((id, text) -> questions.put(id, Map.of("type", YES_NO, "instructions", text)));
		Map<String, Object> body = Map.of("model", properties.decisionModel(), "input", request.input(), "questions",
				questions);
		return call(request.operation(), properties.decisionModel(), "/v1beta/decisions", body, request.timeout(), response -> {
			JsonNode answers = json.readTree(response).path("answers");
			Map<String, Double> yes = new LinkedHashMap<>();
			for (String id : request.questions().keySet()) {
				JsonNode answer = answers.path(id).path(YES_NO);
				if (!answer.isNumber()) {
					throw AiException.invalidResponse();
				}
				yes.put(id, answer.asDouble());
			}
			return yes;
		});
	}

	/** The token fixes model and instruction, so the browser cannot use it for anything else. */
	@Override
	public String liveToken(LiveRequest request) {
		Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		Map<String, Object> setup = Map.of("model", "models/" + request.model(), "generationConfig",
				Map.of("responseModalities", List.of("AUDIO")), "systemInstruction",
				Map.of("parts", List.of(Map.of("text", request.instruction()))), "inputAudioTranscription", Map.of(),
				"outputAudioTranscription", Map.of());
		Map<String, Object> body = Map.of("uses", 1, "expireTime", now.plus(TOKEN_LIFE).toString(),
				"newSessionExpireTime", now.plus(TOKEN_START).toString(), "bidiGenerateContentSetup", setup);
		return call("live_token", request.model(), "/v1beta/auth_tokens", body, TOKEN_TIMEOUT, response -> {
			String token = json.readTree(response).path("name").asString("");
			if (token.isEmpty()) {
				throw AiException.invalidResponse();
			}
			return token;
		});
	}

	private static String generation(String model) {
		return "/v1beta/models/" + model + ":generateContent";
	}

	private <T> T call(String operation, String model, String path, Map<String, Object> body, Duration timeout,
			Function<String, T> read) {
		if (properties.apiKey().isEmpty()) {
			throw AiException.missingKey();
		}
		long start = System.nanoTime();
		String outcome = "ok";
		try {
			HttpResponse<String> response = sendUntilFree(path, body, timeout);
			if (response.statusCode() == 429) {
				Duration pause = minuteLimitPause(response.body());
				if (pause != null && pause.compareTo(LONGEST_LIMIT_PAUSE) <= 0) {
					log.info("AI call {} model={} waits {}ms for the limit per minute", operation, model, pause.toMillis());
					sleep(pause);
					response = sendUntilFree(path, body, timeout);
				}
			}
			requireSuccess(response);
			return read.apply(response.body());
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
			log.info("AI call {} model={} outcome={} duration={}ms", operation, model, outcome,
					TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start));
		}
	}

	/** The provider sends a WAV file or the bare samples. */
	private WavAudio audio(String body) {
		for (JsonNode part : json.readTree(body).path("candidates").path(0).path("content").path("parts")) {
			String type = part.path("inlineData").path("mimeType").asString("").toLowerCase(Locale.ROOT);
			try {
				byte[] data = Base64.getDecoder().decode(part.path("inlineData").path("data").asString(""));
				if (data.length < 2 || data.length > MAX_AUDIO_BYTES) {
					continue;
				}
				if (type.contains("wav")) {
					return WavAudio.read(data);
				}
				if ((type.contains("pcm") || type.contains("l16")) && data.length % 2 == 0) {
					return new WavAudio(PCM_RATE, data);
				}
			}
			catch (IllegalArgumentException ex) {
				throw AiException.invalidResponse();
			}
		}
		throw AiException.invalidResponse();
	}

	/** All tries share the timeout. The provider answers a busy model with 503 and does no work. */
	private HttpResponse<String> sendUntilFree(String path, Map<String, Object> body, Duration timeout) {
		long deadline = System.nanoTime() + timeout.toNanos();
		HttpResponse<String> response = send(path, body, timeout);
		for (Duration pause : BUSY_PAUSES) {
			if (response.statusCode() != 503 || deadline - System.nanoTime() <= pause.toNanos()) {
				return response;
			}
			sleep(pause);
			response = send(path, body, Duration.ofNanos(deadline - System.nanoTime()));
		}
		return response;
	}

	private static void sleep(Duration pause) {
		try {
			Thread.sleep(pause);
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw AiException.unavailable();
		}
	}

	/**
	 * How long to wait if only the limit per minute was reached. Null for the daily quota, and when the
	 * provider does not say which limit it was.
	 */
	private Duration minuteLimitPause(String body) {
		Duration pause = null;
		boolean minute = false;
		try {
			for (JsonNode detail : json.readTree(body).path("error").path("details")) {
				for (JsonNode violation : detail.path("violations")) {
					String quota = violation.path("quotaId").asString("");
					if (quota.contains("PerDay")) {
						return null;
					}
					minute |= quota.contains("PerMinute");
				}
				String delay = detail.path("retryDelay").asString("");
				if (delay.matches("\\d{1,6}(\\.\\d+)?s")) {
					double seconds = Double.parseDouble(delay.substring(0, delay.length() - 1));
					pause = Duration.ofMillis((long) (seconds * 1000)).plus(LIMIT_MARGIN);
				}
			}
		}
		catch (JacksonException ex) {
			return null;
		}
		return !minute ? null : pause == null ? LONGEST_LIMIT_PAUSE : pause;
	}

	private HttpResponse<String> send(String path, Map<String, Object> body, Duration timeout) {
		var httpRequest = HttpRequest
			.newBuilder(properties.baseUrl().resolve(path))
			.header("x-goog-api-key", properties.apiKey())
			.header("Content-Type", "application/json")
			.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
			.build();
		var pending = http.sendAsync(httpRequest, HttpResponse.BodyHandlers.ofString());
		try {
			// HttpRequest.timeout() stops at the headers; this also covers a body that never ends.
			return pending.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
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
		List<Map<String, Object>> parts = new ArrayList<>();
		parts.add(Map.of("text", json.writeValueAsString(request.input())));
		if (request.recording() != null) {
			parts.add(Map.of("inlineData", Map.of("mimeType", "audio/wav", "data",
					Base64.getEncoder().encodeToString(request.recording()))));
		}
		Map<String, Object> generation = new LinkedHashMap<>();
		generation.put("responseMimeType", "application/json");
		generation.put("responseSchema", request.schema());
		// With the default level a lesson took 40 to 90 seconds instead of about 25.
		generation.put("thinkingConfig", Map.of("thinkingLevel", "LOW"));
		if (!MODELS_WITHOUT_LIMITS.contains(request.model())) {
			generation.put("maxOutputTokens", MAX_OUTPUT_TOKENS);
		}
		return Map.of("systemInstruction", Map.of("parts", List.of(Map.of("text", request.instruction()))),
				"contents",
				List.of(Map.of("role", "user", "parts", parts)), "generationConfig", generation);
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
			case 429 -> minuteLimitPause(response.body()) == null ? AiException.quotaExceeded()
					: AiException.rateLimited();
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
