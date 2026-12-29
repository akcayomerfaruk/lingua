package com.vocafolio.practice;

import static com.vocafolio.ApiAssertions.assertError;
import static com.vocafolio.ApiAssertions.read;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.vocafolio.MutableClockConfiguration;
import com.vocafolio.TestcontainersConfiguration;
import com.vocafolio.ai.FakeAi;
import com.vocafolio.entry.EntryClient;
import com.vocafolio.reading.BrowserReadings;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

import tools.jackson.databind.json.JsonMapper;

/** Live conversations: the browser talks to the provider and sends the server what was recognised. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = { "vocafolio.notebooks.cleanup-cron=-",
		"vocafolio.practice.cleanup-cron=-", "vocafolio.ai.daily-call-limit=5" })
@Import({ TestcontainersConfiguration.class, FakeAi.class, MutableClockConfiguration.class })
class SpeakingTests {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	@LocalServerPort
	int port;

	@Autowired
	FakeAi ai;

	EntryClient user;

	@BeforeEach
	void prepare() throws Exception {
		ai.reset();
		BrowserPractice.answerWith(ai);
		BrowserReadings.answerWith(ai);
		user = EntryClient.withNewNotebook(port);
	}

	@Test
	void aTokenOpensAConversationThatKnowsTheLearnerAndWhatWasSaid() throws Exception {
		var created = create("{\"mode\": \"speaking\", \"level\": \"B1\", \"topic\": \"tatil\"}");
		assertThat(created.statusCode()).as(created.body()).isEqualTo(201);

		var token = token(created);
		assertThat(token.statusCode()).as(token.body()).isEqualTo(200);
		assertThat(token.headers().firstValue("Cache-Control")).hasValueSatisfying(value -> assertThat(value).contains("no-store"));
		assertThat(text(token, "$.token")).isEqualTo("auth_tokens/1");
		assertThat(this.<Boolean>json(token, "$.has_history")).isFalse();
		String instruction = text(token, "$.config.systemInstruction.parts[0].text");
		assertThat(instruction).contains("tatil", "\"level\":\"B1\"", "\"target\":\"Italian\"");
		assertThat(ai.live().getFirst().instruction()).isEqualTo(instruction);
		assertThat(ai.live().getFirst().model()).isEqualTo(text(token, "$.model"))
			.isEqualTo(read(user.browser.get("/api/ai/models"), "$.selected_live_model"));

		said(created, 0, "user", "Vado al mare");
		var again = token(created);
		assertThat(this.<Boolean>json(again, "$.has_history")).isTrue();
		assertThat(text(again, "$.config.systemInstruction.parts[0].text")).contains("Vado al mare");
	}

	@Test
	void everyConnectionCountsForTheDailyLimit() throws Exception {
		var session = create("{\"mode\": \"speaking\"}");
		for (int i = 0; i < 5; i++) {
			assertThat(token(session).statusCode()).isEqualTo(200);
		}
		assertThat(token(session).statusCode()).isGreaterThanOrEqualTo(400);
		assertThat(ai.live()).hasSize(5);
	}

	@Test
	void sentencesAreStoredOnceAndInOrder() throws Exception {
		var session = create("{\"mode\": \"speaking\"}");
		var second = said(session, 1, "assistant", "Che bello!");
		assertThat(second.statusCode()).as(second.body()).isEqualTo(200);
		var both = said(second, 0, "user", "Vado al mare");
		assertThat(texts(both)).containsExactly("Vado al mare", "Che bello!");
		assertThat(text(both, "$.state.live_model")).isEqualTo("live");
		assertThat(text(both, "$.state.messages[0].created_at")).isEqualTo("2026-07-01T10:00:00Z");

		// The reply was interrupted after it had been stored.
		var interrupted = send(both, Map.of("action", "transcript", "message_id", "m1", "sequence", 1, "role", "assistant",
				"text", "Che bello!", "message_revision", 2, "interrupted", true));
		assertThat(this.<Boolean>json(interrupted, "$.state.messages[1].interrupted")).isTrue();
		var late = said(interrupted, 1, "assistant", "Che");
		assertThat(late.statusCode()).isEqualTo(200);
		assertThat(texts(late)).as("an older version changes nothing").containsExactly("Vado al mare", "Che bello!");

		assertError(send(late, Map.of("action", "transcript", "message_id", "other", "sequence", 1, "role", "user", "text",
				"Ciao")), 400, "invalid_selection");
		assertError(send(late, Map.of("action", "transcript", "message_id", "m1", "sequence", 1, "role", "user", "text",
				"Ciao", "message_revision", 3)), 400, "invalid_selection");
		assertError(send(late, Map.of("action", "transcript", "text", "Ciao")), 400, "invalid_selection");
		assertError(said(late, 2, "user", " "), 400, "empty_text");
		assertError(said(session, 2, "user", "Ciao"), 409, "stale_session");
	}

	@Test
	void aRepeatedSentenceIsStoredOnce() throws Exception {
		var session = create("{\"mode\": \"speaking\"}");
		Map<String, Object> request = Map.of("action", "transcript", "request_id", "m0:1", "message_id", "m0", "sequence", 0,
				"role", "user", "text", "Vado al mare");
		var stored = send(session, request);
		assertThat(send(session, request).body()).isEqualTo(stored.body());
	}

	@Test
	void aCorrectionKeepsWhatWasRecognisedAndOutdatesTheAnalysis() throws Exception {
		var session = said(create("{\"mode\": \"speaking\"}"), 0, "assistant", "Ciao!");
		session = said(session, 1, "user", "Vado al male");
		var analysed = send(session, Map.of("action", "evaluate"));
		assertThat(analysed.statusCode()).as(analysed.body()).isEqualTo(200);
		assertThat(this.<Boolean>json(analysed, "$.state.feedback_stale")).isFalse();

		var corrected = send(analysed, Map.of("action", "revise_transcript", "message_id", "m1", "text", "Vado al mare"));
		assertThat(corrected.statusCode()).as(corrected.body()).isEqualTo(200);
		assertThat(texts(corrected)).containsExactly("Ciao!", "Vado al mare");
		assertThat(text(corrected, "$.state.messages[1].original_text")).isEqualTo("Vado al male");
		assertThat(this.<Boolean>json(corrected, "$.state.messages[1].edited")).isTrue();
		assertThat(this.<Boolean>json(corrected, "$.state.feedback_stale")).isTrue();

		var twice = send(corrected, Map.of("action", "revise_transcript", "message_id", "m1", "text", "Vado in montagna"));
		assertThat(text(twice, "$.state.messages[1].original_text")).isEqualTo("Vado al male");
		var late = send(twice, Map.of("action", "transcript", "message_id", "m1", "sequence", 1, "role", "user", "text",
				"Vado al male", "message_revision", 9));
		assertThat(texts(late)).as("the learner knows best").containsExactly("Ciao!", "Vado in montagna");
		assertError(send(late, Map.of("action", "revise_transcript", "message_id", "m0", "text", "x")), 400,
				"invalid_selection");
		assertError(send(late, Map.of("action", "revise_transcript", "message_id", "m1", "text", " ")), 400,
				"invalid_selection");
	}

	@Test
	void onlyWholeSentencesAreAnalysedAndNeverTheirSound() throws Exception {
		var session = send(create("{\"mode\": \"speaking\"}"), Map.of("action", "transcript", "message_id", "m0", "sequence", 0,
				"role", "user", "text", "E poi", "transcript_status", "partial"));
		assertError(send(session, Map.of("action", "evaluate")), 400, "empty_text");
		assertError(send(session, Map.of("action", "message", "text", "Ciao")), 400, "invalid_action");

		// The fake AI quotes the first message of the learner, which is only half a sentence.
		session = said(session, 1, "user", "Vado al mare");
		assertError(send(session, Map.of("action", "evaluate")), 503, "invalid_response");
		assertThat(ai.lastInput("chat_analysis")).contains("\"transcript_status\":\"partial\"");
	}

	@Test
	void aKeptConversationIsInTheHistoryWithItsDuration() throws Exception {
		var session = said(create("{\"mode\": \"speaking\"}"), 0, "user", "Ieri sono andato al mare");
		var finished = send(session, Map.of("action", "finish", "speaking_duration_ms", 4200));
		assertThat(finished.statusCode()).as(finished.body()).isEqualTo(200);
		Object kept = json(finished, "$.archive_id");

		var history = user.get("/practice/history-page?mode=speaking");
		assertThat(text(history, "$.items[0].title")).isEqualTo("Ieri sono andato al mare");
		assertThat(read(history, "$.items[0].speaking_duration_ms").toString()).isEqualTo("4200");
		assertThat(history.body()).as("the page shows the first measure it finds").doesNotContain("word_count", "message_count");
		assertThat(this.<List<?>>json(user.get("/practice/history-page?mode=chat"), "$.items")).isEmpty();

		var saved = user.get("/practice/" + kept);
		assertError(user.post("/practice/" + kept + "/live-token", ""), 409, "session_completed");
		assertError(said(saved, 1, "user", "Ancora"), 409, "session_completed");
		var analysed = send(saved, Map.of("action", "evaluate"));
		assertThat(text(analysed, "$.state.feedback.title")).isEqualTo("Deniz günü");
		assertThat(practised()).isEqualTo(1);
	}

	@Test
	void aConversationThatWasLeftIsContinuedWithItsDuration() throws Exception {
		var session = send(create("{\"mode\": \"speaking\"}"),
				Map.of("action", "transcript", "message_id", "m0", "sequence", 0, "message_revision", 1, "role", "user",
						"text", "Vado al mare", "transcript_status", "final", "speaking_duration_ms", 3000));
		var history = user.get("/practice/history-page?mode=speaking");
		assertThat(text(history, "$.items[0].status")).isEqualTo("active");
		assertThat(read(history, "$.items[0].speaking_duration_ms").toString()).isEqualTo("3000");
		assertThat(user.post("/practice/" + id(session) + "/live-token", "").statusCode()).isEqualTo(200);
		assertThat(send(session, Map.of("action", "finish")).statusCode()).isEqualTo(200);
		assertThat(read(user.get("/practice/" + id(session)), "$.state.speaking_duration_ms").toString()).isEqualTo("3000");
	}

	@Test
	void aConversationCountsOnceTheLearnerSpoke() throws Exception {
		var silent = said(create("{\"mode\": \"speaking\"}"), 0, "assistant", "Ciao!");
		assertThat(send(silent, Map.of("action", "finish")).statusCode()).isEqualTo(200);
		assertThat(practised()).isZero();
		var spoken = said(create("{\"mode\": \"speaking\"}"), 0, "user", "Ciao!");
		assertThat(send(spoken, Map.of("action", "finish")).statusCode()).isEqualTo(200);
		assertThat(practised()).isEqualTo(1);
	}

	@Test
	void aWordOfTheTranscriptIsExplained() throws Exception {
		var session = said(create("{\"mode\": \"speaking\"}"), 0, "user", "Vado al mare domani");
		var explained = user.post("/practice/" + id(session) + "/explain",
				"{\"message_id\": \"m0\", \"message_revision\": 1, \"selection\": \"mare\", \"start\": 8, \"end\": 12}");
		assertThat(explained.statusCode()).as(explained.body()).isEqualTo(200);
		assertThat(text(explained, "$.term")).isEqualTo("mare");
	}

	@Test
	void onlyTheOwnerOfALiveConversationGetsAToken() throws Exception {
		var session = create("{\"mode\": \"speaking\"}");
		var stranger = EntryClient.withNewNotebook(port);
		String path = "/practice/" + id(session) + "/live-token";
		assertThat(stranger.browser.post(user.notebook + path, "").statusCode()).isEqualTo(404);
		assertError(stranger.post(path, ""), 404, "not_found");
		assertError(token(create("{\"mode\": \"chat\"}")), 400, "invalid_action");
		assertThat(ai.live()).isEmpty();
	}

	@Test
	void aVeryLongConversationGetsNoNewConnection() throws Exception {
		var session = create("{\"mode\": \"speaking\"}");
		for (int i = 0; i < 5; i++) {
			session = said(session, i, "user", "a".repeat(20000));
			assertThat(session.statusCode()).as("what was said is never lost").isEqualTo(200);
		}
		assertError(token(session), 400, "chat_limit");
	}

	private HttpResponse<String> create(String json) throws Exception {
		return user.post("/practice", json);
	}

	private HttpResponse<String> token(HttpResponse<String> session) throws Exception {
		return user.post("/practice/" + id(session) + "/live-token", "");
	}

	private HttpResponse<String> said(HttpResponse<String> session, int sequence, String role, String text) throws Exception {
		return send(session, Map.of("action", "transcript", "message_id", "m" + sequence, "sequence", sequence, "role", role,
				"text", text, "message_revision", 1, "captured_at", "2026-07-01T10:00:00.000Z", "model", "live"));
	}

	private HttpResponse<String> send(HttpResponse<String> session, Map<String, Object> action) throws Exception {
		Map<String, Object> request = new LinkedHashMap<>();
		request.put("request_id", UUID.randomUUID().toString());
		request.put("revision", read(session, "$.revision"));
		request.putAll(action);
		return user.post("/practice/" + id(session) + "/actions", JSON.writeValueAsString(request));
	}

	private List<String> texts(HttpResponse<String> session) {
		return json(session, "$.state.messages[*].text");
	}

	private static long id(HttpResponse<String> session) {
		return ((Number) read(session, "$.id")).longValue();
	}

	private int practised() throws Exception {
		List<Integer> days = read(user.get("/stats/daily"), "$[*].practiced");
		return days.stream().mapToInt(Integer::intValue).sum();
	}

	private <T> T json(HttpResponse<String> response, String path) {
		return read(response, path);
	}

	private static String text(HttpResponse<String> response, String path) {
		return read(response, path);
	}

}
