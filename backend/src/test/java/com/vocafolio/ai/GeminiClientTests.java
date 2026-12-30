package com.vocafolio.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicInteger;

import com.jayway.jsonpath.JsonPath;
import com.vocafolio.common.WavAudio;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import tools.jackson.databind.json.JsonMapper;

/** Runs against a small local HTTP server that plays the provider. */
@ExtendWith(OutputCaptureExtension.class)
class GeminiClientTests {

	private static final String KEY = "test-key-value";

	private HttpServer server;

	private volatile String receivedPath;

	private volatile String receivedKey;

	private volatile String receivedBody;

	record Answer(String word) {
	}

	@BeforeEach
	void startServer() throws Exception {
		server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		server.start();
	}

	@AfterEach
	void stopServer() {
		server.stop(0);
	}

	@Test
	void sendsInstructionDataAndSchemaAndReadsTheAnswer() {
		respond(200, answer("{\\\"word\\\": \\\"gatto\\\"}"));

		assertThat(client(KEY).generate(request("gemini-3.8-flash"))).isEqualTo(new Answer("gatto"));

		assertThat(receivedPath).isEqualTo("/v1beta/models/gemini-3.8-flash:generateContent");
		assertThat(receivedKey).isEqualTo(KEY);
		assertThat(JsonPath.<String>read(receivedBody, "$.systemInstruction.parts[0].text")).isEqualTo("Translate.");
		assertThat(JsonPath.<String>read(receivedBody, "$.contents[0].parts[0].text")).isEqualTo("{\"text\":\"kedi\"}");
		assertThat(JsonPath.<String>read(receivedBody, "$.generationConfig.responseSchema.type")).isEqualTo("object");
		assertThat(JsonPath.<Integer>read(receivedBody, "$.generationConfig.maxOutputTokens")).isEqualTo(6000);
		assertThat(JsonPath.<String>read(receivedBody, "$.generationConfig.thinkingConfig.thinkingLevel")).isEqualTo("LOW");
	}

	@Test
	void modelWithoutLimitsGetsNoOutputLimit() {
		respond(200, answer("{\\\"word\\\": \\\"gatto\\\"}"));

		for (String model : List.of("gemini-4-hydrogen", "gemini-helium")) {
			client(KEY).generate(request(model));

			assertThat(JsonPath.<Map<String, Object>>read(receivedBody, "$.generationConfig")).as(model)
				.containsEntry("thinkingConfig", Map.of("thinkingLevel", "LOW"))
				.doesNotContainKey("maxOutputTokens");
		}
	}

	@ParameterizedTest
	@CsvSource({ "400, provider_unavailable", "401, authentication_failed", "403, model_not_found",
			"404, model_not_found", "429, quota_exceeded", "500, provider_unavailable", "503, provider_busy" })
	void providerErrorsBecomeStableCodes(int status, String code) {
		respond(status, "{\"error\": {\"message\": \"private provider text\"}}");

		assertFailure(KEY, code);
	}

	@Test
	void busyModelIsAskedAgain() {
		var calls = new AtomicInteger();
		handle(exchange -> {
			boolean busy = calls.incrementAndGet() == 1;
			byte[] bytes = (busy ? "{}" : answer("{\\\"word\\\": \\\"gatto\\\"}")).getBytes(StandardCharsets.UTF_8);
			exchange.sendResponseHeaders(busy ? 503 : 200, bytes.length);
			exchange.getResponseBody().write(bytes);
		});

		var patient = new AiRequest<>("test", "gemini-3.8-flash", "Translate.", Map.of("text", "kedi"),
				Map.of("type", "object"), Answer.class, Duration.ofSeconds(20));
		assertThat(client(KEY).generate(patient)).isEqualTo(new Answer("gatto"));
		assertThat(calls).hasValue(2);
	}

	@Test
	void theLimitPerMinuteIsWaitedForOnce() {
		var calls = new AtomicInteger();
		handle(exchange -> {
			boolean limited = calls.incrementAndGet() == 1;
			byte[] bytes = (limited ? limit("PerMinute", "0.2s") : answer("{\\\"word\\\": \\\"gatto\\\"}"))
				.getBytes(StandardCharsets.UTF_8);
			exchange.sendResponseHeaders(limited ? 429 : 200, bytes.length);
			exchange.getResponseBody().write(bytes);
		});
		assertThat(client(KEY).generate(request("gemini-3.8-flash"))).isEqualTo(new Answer("gatto"));
		assertThat(calls).hasValue(2);

		respond(429, limit("PerMinute", "0s"));
		assertFailure(KEY, "provider_rate_limited");
		respond(429, limit("PerMinute", "58s"));
		assertFailure(KEY, "provider_rate_limited");
		respond(429, limit("PerDay", "1s"));
		assertFailure(KEY, "quota_exceeded");
		respond(429, "not json");
		assertFailure(KEY, "quota_exceeded");
	}

	private static String limit(String period, String delay) {
		return """
				{"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "details": [
				  {"@type": "type.googleapis.com/google.rpc.QuotaFailure",
				   "violations": [{"quotaId": "GenerateRequests%sPerProjectPerModel-FreeTier"}]},
				  {"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": "%s"}]}}""".formatted(period, delay);
	}

	@Test
	void wrongKeyIsRecognisedInABadRequest() {
		respond(400, "{\"error\": {\"details\": [{\"reason\": \"API_KEY_INVALID\"}]}}");

		assertFailure(KEY, "authentication_failed");
	}

	@Test
	void unusableAnswersAreInvalid() {
		for (String body : List.of("not json", "{}", "{\"candidates\": [{\"finishReason\": \"SAFETY\"}]}",
				answer("{\\\"word\\\": \\\"ga"), answer("null"), answer("[1]"))) {
			respond(200, body);
			assertFailure(KEY, "invalid_response");
		}
	}

	@Test
	void answerThatNeverEndsTimesOut() {
		var finished = new CountDownLatch(1);
		handle(exchange -> {
			exchange.sendResponseHeaders(200, 0);
			exchange.getResponseBody().write('{');
			exchange.getResponseBody().flush();
			finished.await();
		});

		assertFailure(KEY, "provider_timeout");
		finished.countDown();
	}

	@Test
	void unreachableProviderAndMissingKeyAreReported() {
		assertFailure("", "missing_key");
		server.stop(0);
		assertFailure(KEY, "provider_unavailable");
	}

	@Test
	void logHasNoKeyQuestionOrAnswer(CapturedOutput output) {
		respond(200, answer("{\\\"word\\\": \\\"gatto"));
		assertFailure(KEY, "invalid_response");

		assertThat(output).contains("AI call test model=gemini-3.8-flash outcome=unreadable_answer")
			.doesNotContain(KEY, "kedi", "gatto", "Translate.");
	}

	@Test
	void quotesAroundTheKeyAreRemovedAndTheKeyIsNeverPrinted() {
		assertThat(properties("\"" + KEY + "\"").apiKey()).isEqualTo(KEY);
		assertThat(properties(KEY)).asString().doesNotContain(KEY);
	}

	@Test
	void aRecordingIsSentNextToTheQuestion() {
		respond(200, answer("{\\\"word\\\": \\\"gatto\\\"}"));
		var question = new AiRequest<>("test", "gemini-3.8-flash", "Listen.", Map.of("text", "kedi"),
				Map.of("type", "object"), Answer.class, Duration.ofSeconds(5), new byte[] { 1, 2, 3 });

		client(KEY).generate(question);

		assertThat(JsonPath.<String>read(receivedBody, "$.contents[0].parts[1].inlineData.mimeType")).isEqualTo("audio/wav");
		assertThat(JsonPath.<String>read(receivedBody, "$.contents[0].parts[1].inlineData.data")).isEqualTo("AQID");
	}

	@Test
	void readsATextAloud() {
		WavAudio tone = FakeAi.tone(1);
		respond(200, sound("audio/wav", tone.file()));
		WavAudio spoken = client(KEY).speak(new SpeechRequest("gemini-tts", "Ciao", Duration.ofSeconds(5)));
		assertThat(spoken.samples()).isEqualTo(tone.samples());
		assertThat(receivedPath).isEqualTo("/v1beta/models/gemini-tts:generateContent");
		assertThat(JsonPath.<String>read(receivedBody, "$.contents[0].parts[0].text")).isEqualTo("Ciao");
		assertThat(JsonPath.<List<String>>read(receivedBody, "$.generationConfig.responseModalities")).containsExactly("AUDIO");

		respond(200, sound("audio/L16;codec=pcm;rate=24000", tone.samples()));
		assertThat(client(KEY).speak(new SpeechRequest("gemini-tts", "Ciao", Duration.ofSeconds(5))).seconds()).isEqualTo(1);
	}

	@Test
	void answersYesNoQuestionsWithProbabilities() {
		respond(200, """
				{"answers": {"b": {"type": "noul", "noul": 0.03, "confidence": 0.97},
				             "a": {"type": "noul", "noul": 1, "confidence": 1}}, "usage": {}}""");
		Map<String, String> questions = new LinkedHashMap<>();
		questions.put("a", "Is it a cat?");
		questions.put("b", "Is it a dog?");
		var request = new DecisionRequest("test", "gatto", questions, Duration.ofSeconds(5));

		assertThat(client(KEY).decide(request)).isEqualTo(Map.of("a", 1.0, "b", 0.03));

		assertThat(receivedPath).isEqualTo("/v1beta/decisions");
		assertThat(receivedKey).isEqualTo(KEY);
		assertThat(JsonPath.<String>read(receivedBody, "$.model")).isEqualTo("gemini-decision");
		assertThat(JsonPath.<String>read(receivedBody, "$.input")).isEqualTo("gatto");
		assertThat(JsonPath.<Map<String, Object>>read(receivedBody, "$.questions.b"))
			.isEqualTo(Map.of("type", "noul", "instructions", "Is it a dog?"));

		respond(200, "{\"answers\": {\"a\": {\"noul\": 1}}}");
		assertThatExceptionOfType(AiException.class).isThrownBy(() -> client(KEY).decide(request))
			.satisfies(ex -> assertThat(ex.getCode()).isEqualTo("invalid_response"));
	}

	@Test
	void unusableSoundIsInvalid() {
		for (String body : List.of("{}", answer("text"), sound("audio/wav", new byte[] { 1, 2, 3 }),
				sound("audio/mpeg", new byte[] { 1, 2 }), sound("audio/pcm", new byte[3]))) {
			respond(200, body);
			assertThatExceptionOfType(AiException.class)
				.isThrownBy(() -> client(KEY).speak(new SpeechRequest("gemini-tts", "Ciao", Duration.ofSeconds(5))))
				.satisfies(ex -> assertThat(ex.getCode()).isEqualTo("invalid_response"));
		}
	}

	@Test
	void getsATokenThatFixesTheConversationAndSoonExpires(CapturedOutput output) {
		respond(200, "{\"name\": \"auth_tokens/secret\"}");
		Instant before = Instant.now();
		assertThat(client(KEY).liveToken(new LiveRequest("gemini-live", "Talk."))).isEqualTo("auth_tokens/secret");

		assertThat(receivedPath).isEqualTo("/v1beta/auth_tokens");
		assertThat(receivedKey).isEqualTo(KEY);
		assertThat(JsonPath.<Integer>read(receivedBody, "$.uses")).isEqualTo(1);
		assertThat(Instant.parse(JsonPath.read(receivedBody, "$.newSessionExpireTime")))
			.isBetween(before.plusSeconds(58), before.plusSeconds(70));
		assertThat(Instant.parse(JsonPath.read(receivedBody, "$.expireTime")))
			.isBetween(before.plusSeconds(1798), before.plusSeconds(1810));
		String setup = "$.bidiGenerateContentSetup.";
		assertThat(JsonPath.<String>read(receivedBody, setup + "model")).isEqualTo("models/gemini-live");
		assertThat(JsonPath.<String>read(receivedBody, setup + "systemInstruction.parts[0].text")).isEqualTo("Talk.");
		assertThat(JsonPath.<Map<String, Object>>read(receivedBody, setup + "inputAudioTranscription")).isEmpty();
		assertThat(output).doesNotContain("auth_tokens/secret", "Talk.");

		respond(200, "{}");
		assertThatExceptionOfType(AiException.class)
			.isThrownBy(() -> client(KEY).liveToken(new LiveRequest("gemini-live", "Talk.")))
			.satisfies(ex -> assertThat(ex.getCode()).isEqualTo("invalid_response"));
	}

	private static String sound(String type, byte[] data) {
		return "{\"candidates\": [{\"content\": {\"parts\": [{\"inlineData\": {\"mimeType\": \"%s\", \"data\": \"%s\"}}]}}]}"
			.formatted(type, Base64.getEncoder().encodeToString(data));
	}

	private void assertFailure(String key, String code) {
		assertThatExceptionOfType(AiException.class)
			.isThrownBy(() -> client(key).generate(request("gemini-3.8-flash")))
			.satisfies(ex -> assertThat(ex.getCode()).isEqualTo(code))
			.withNoCause()
			.withMessageNotContaining("private");
	}

	private GeminiClient client(String key) {
		return new GeminiClient(properties(key), JsonMapper.builder().build());
	}

	private AiProperties properties(String key) {
		return new AiProperties(key, URI.create("http://localhost:" + server.getAddress().getPort()), "",
				List.of("gemini-3.8-flash"), List.of("gemini-tts"), List.of("gemini-live"), "gemini-decision", 100);
	}

	private static AiRequest<Answer> request(String model) {
		return new AiRequest<>("test", model, "Translate.", Map.of("text", "kedi"), Map.of("type", "object"),
				Answer.class, Duration.ofSeconds(1));
	}

	private static String answer(String escapedText) {
		return "{\"candidates\": [{\"content\": {\"parts\": [{\"text\": \"" + escapedText + "\"}]}}]}";
	}

	private void respond(int status, String body) {
		handle(exchange -> {
			receivedPath = exchange.getRequestURI().getPath();
			receivedKey = exchange.getRequestHeaders().getFirst("x-goog-api-key");
			receivedBody = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
			byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
			exchange.sendResponseHeaders(status, bytes.length);
			exchange.getResponseBody().write(bytes);
		});
	}

	private interface Handler {

		void handle(HttpExchange exchange) throws Exception;

	}

	private void handle(Handler handler) {
		try {
			server.removeContext("/");
		}
		catch (IllegalArgumentException ex) {
			// Nothing was registered yet.
		}
		server.createContext("/", exchange -> {
			try (exchange) {
				handler.handle(exchange);
			}
			catch (InterruptedException ex) {
				Thread.currentThread().interrupt();
			}
			catch (Exception ex) {
				throw new IllegalStateException(ex);
			}
		});
	}

}
