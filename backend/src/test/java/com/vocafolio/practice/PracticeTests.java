package com.vocafolio.practice;

import static com.vocafolio.ApiAssertions.assertError;
import static com.vocafolio.ApiAssertions.read;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import com.vocafolio.BrowserClient;
import com.vocafolio.MutableClock;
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
import org.springframework.jdbc.core.simple.JdbcClient;

import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT,
		properties = { "vocafolio.notebooks.cleanup-cron=-", "vocafolio.practice.cleanup-cron=-" })
@Import({ TestcontainersConfiguration.class, FakeAi.class, MutableClockConfiguration.class })
class PracticeTests {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private static final String SOUND = "{\"mode\": \"shadowing\", \"material\": \"Ciao a tutti. Come state?\"}";

	private static final String TEXT = "Ieri ho andato al mare con mia sorella e abbiamo mangiato un gelato.";

	@LocalServerPort
	int port;

	@Autowired
	FakeAi ai;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	MutableClock clock;

	@Autowired
	PracticeCleanup cleanup;

	EntryClient user;

	@BeforeEach
	void prepare() throws Exception {
		ai.reset();
		BrowserPractice.answerWith(ai);
		BrowserReadings.answerWith(ai);
		user = EntryClient.withNewNotebook(port);
	}

	@Test
	void aTaskIsWrittenCheckedAndSetOnlyOnce() throws Exception {
		var created = create("{\"mode\": \"writing\", \"level\": \"B1\", \"writing_format\": \"letter\", \"topic\": \"tatil\"}");
		assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
		assertThat(created.headers().firstValue("Cache-Control")).hasValueSatisfying(value -> assertThat(value).contains("no-store"));
		assertThat(id(created)).as("only sound practices are temporary").isPositive();

		var task = act(created, "generate", null);
		assertThat(task.statusCode()).as(task.body()).isEqualTo(200);
		assertThat(read(task, "$.revision").toString()).isEqualTo("1");
		assertThat(read(task, "$.state.assignment.min_words").toString()).isEqualTo("10");
		assertThat(task.body()).as("internal data stays on the server").doesNotContain("request_ids");
		assertThat(ai.operations()).containsExactly("writing_task", "writing_task_review");
		assertThat(ai.models()).containsOnly(text(task, "$.state.active_model"));
		assertThat(ai.lastInput("writing_task")).contains("\"level\":\"B1\"", "\"writing_format\":\"letter\"", "tatil",
				"\"target\":\"Italian\"", "\"native\":\"Turkish\"");
		assertError(act(task, "generate", null), 409, "already_generated");
	}

	@Test
	void aTaskIsRepairedOnceAndThenOnlyHasToKeepTheRules() throws Exception {
		ai.answer("writing_task_review", request -> "{\"valid\": false, \"issues\": [\"Too vague\"]}");
		var created = create("{\"mode\": \"writing\"}");
		assertThat(text(act(created, "generate", null), "$.state.assignment.title")).isEqualTo("Una giornata speciale");
		assertThat(ai.operations()).as("the second task is not reviewed again")
			.containsExactly("writing_task", "writing_task_review", "writing_task");
		assertThat(ai.lastInput("writing_task")).contains("Too vague");

		ai.answer("writing_task", request -> BrowserPractice.task(List.of()));
		created = create("{\"mode\": \"writing\"}");
		assertError(act(created, "generate", null), 503, "invalid_response");
		assertThat(ai.lastInput("writing_task")).contains("requirements must have 1-7 different entries.");
		assertThat(read(open(created), "$.revision").toString()).as("a failure changes nothing").isEqualTo("0");

		ai.reset();
		ai.answer("writing_task", request -> {
			throw FakeAi.quotaExceeded();
		});
		assertError(act(created, "generate", null), 503, "quota_exceeded");
		assertThat(ai.operations()).as("no second call without quota").hasSize(1);
	}

	@Test
	void anAssessmentMeasuresTheTextAndKeepsEveryVersion() throws Exception {
		var task = act(create("{\"mode\": \"writing\"}"), "generate", null);
		assertError(act(task, "evaluate", "  "), 400, "empty_text");

		var first = act(task, "evaluate", TEXT);
		assertThat(first.statusCode()).as(first.body()).isEqualTo(200);
		assertThat(text(first, "$.state.feedback.task_status")).isEqualTo("complete");
		assertThat(this.<List<Integer>>json(first, "$.state.feedback.requirements[*].measurement.count"))
			.as("the server counts the words")
			.containsExactly(13);
		assertThat(text(first, "$.state.feedback.corrections[0].quote")).isEqualTo("ho andato");

		var second = act(first, "evaluate", "Il mare è bello.");
		assertThat(text(second, "$.state.feedback.task_status")).isEqualTo("incomplete");
		assertThat(this.<List<String>>json(second, "$.state.versions[*].text")).containsExactly(TEXT, "Il mare è bello.");
		assertThat(read(second, "$.state.evaluation_count").toString()).isEqualTo("2");

		assertError(act(second, "hint", null), 400, "invalid_action");
	}

	@Test
	void anOwnTextIsJudgedWithoutTaskFormatOrLevel() throws Exception {
		var created = create(JSON.writeValueAsString(
				Map.of("mode", "writing", "writing_format", "essay", "material", TEXT, "level", "")));
		assertThat(text(created, "$.state.draft")).isEqualTo(TEXT);
		assertThat(text(created, "$.state.level")).isEmpty();
		var assessed = act(created, "evaluate", null);
		assertThat(assessed.statusCode()).as(assessed.body()).isEqualTo(200);
		assertThat(this.<List<?>>json(assessed, "$.state.feedback.requirements")).isEmpty();
		assertThat(assessed.body()).doesNotContain("task_status");
		assertThat(ai.lastInput("writing_feedback")).doesNotContain("writing_format", "\"level\"", "\"assignment\"");
	}

	@Test
	void notebookEntriesAreGivenToTheAi() throws Exception {
		int word = user.word("spiaggia", "kumsal", "\"level\": \"B1\"");
		assertError(create("{\"mode\": \"chat\", \"source\": \"notebook\", \"word_selection\": \"manual\", \"word_ids\": [%d]}"
			.formatted(word)), 400, "invalid_selection");
		jdbc.sql("update words set learning_status = 'LEARNED' where id = ?").param(word).update();

		var chat = create("{\"mode\": \"chat\", \"source\": \"notebook\", \"writing_format\": null}");
		assertThat(text(chat, "$.state.level")).isEqualTo("B1");
		assertThat(this.<List<String>>json(chat, "$.state.words")).containsExactly("spiaggia");
		act(chat, "message", "Ciao!");
		assertThat(ai.lastInput("chat_reply")).contains("spiaggia", "kumsal");
	}

	@Test
	void aChatRemembersNotesHintsAndIsAnalysed() throws Exception {
		var chat = create("{\"mode\": \"chat\"}");
		assertError(act(chat, "evaluate", null), 400, "empty_text");
		assertError(act(chat, "generate", null), 400, "invalid_action");

		var first = act(chat, "message", "Ieri ho andato al mare");
		assertThat(this.<List<String>>json(first, "$.state.messages[*].role")).containsExactly("user", "assistant");
		assertThat(text(first, "$.state.messages[0].notes[0].quote")).isEqualTo("ho andato");
		assertThat(text(first, "$.state.messages[0].client_id")).isNotBlank();
		var hint = act(act(first, "draft", "Con mia"), "hint", null);
		assertThat(text(hint, "$.state.hint")).isEqualTo("Kiminle gittiğini anlat.");
		assertThat(ai.lastInput("chat_hint")).contains("Con mia", "Ieri ho andato");

		var analysed = act(hint, "evaluate", null);
		assertThat(text(analysed, "$.state.feedback.title")).isEqualTo("Deniz günü");
		assertThat(this.<Boolean>json(analysed, "$.state.feedback_stale")).isFalse();
		var later = act(analysed, "message", "Con mia sorella");
		assertThat(this.<Boolean>json(later, "$.state.feedback_stale")).isTrue();
		assertThat(text(later, "$.state.draft")).as("the sent draft is gone").isEmpty();
	}

	@Test
	void anAnalysisQuotingThePartnerIsRefused() throws Exception {
		var chat = act(create("{\"mode\": \"chat\"}"), "message", "Ciao, come stai oggi?");
		String partner = text(chat, "$.state.messages[1].id");
		ai.answer("chat_analysis_audit", request -> BrowserPractice.analysis(partner, "Che bello", true));
		assertError(act(chat, "evaluate", null), 503, "invalid_response");
		assertThat(ai.operations().stream().filter("chat_analysis"::equals)).hasSize(2);
	}

	@Test
	void aLongConversationIsStopped() throws Exception {
		var chat = create("{\"mode\": \"chat\"}");
		String message = "a".repeat(20000);
		HttpResponse<String> latest = chat;
		for (int i = 0; i < 4; i++) {
			latest = act(latest, "message", message);
			assertThat(latest.statusCode()).isEqualTo(200);
		}
		assertError(act(latest, "message", message), 400, "chat_limit");
	}

	@Test
	void aRepeatedRequestIsCarriedOutOnceAndAnOldRevisionIsRefused() throws Exception {
		var chat = create("{\"mode\": \"chat\"}");
		String request = action(chat, "message", "Ciao a tutti", UUID.randomUUID().toString());
		var sent = send(chat, request);
		var again = send(chat, request);
		assertThat(again.body()).isEqualTo(sent.body());
		assertThat(ai.operations()).containsExactly("chat_reply");
		assertError(act(chat, "message", "Altro"), 409, "stale_session");
	}

	@Test
	void theSameRequestSentAtOnceAddsOneMessage() throws Exception {
		var chat = create("{\"mode\": \"chat\"}");
		String request = action(chat, "message", "Ciao a tutti", UUID.randomUUID().toString());
		for (var response : together(4, client -> client.post("/practice/" + id(chat) + "/actions", request))) {
			assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
			assertThat(this.<List<?>>json(response, "$.state.messages")).hasSize(2);
		}
		assertThat(this.<List<?>>json(open(chat), "$.state.messages")).hasSize(2);
	}

	@Test
	void whatIsWrittenIsSavedAndContinuedUntilItIsFinished() throws Exception {
		var untouched = act(create("{\"mode\": \"writing\", \"topic\": \"tatil\"}"), "generate", null);
		assertThat(history("")).as("a task alone is nothing of the learner's").isEmpty();
		var draft = act(untouched, "draft", TEXT);
		var listed = user.get("/practice/history-page");
		assertThat(text(listed, "$.items[0].status")).isEqualTo("active");
		assertThat(text(listed, "$.items[0].title")).isEqualTo("Una giornata speciale");
		assertThat(text(listed, "$.items[0].excerpt")).isEqualTo(TEXT);

		clock.advance(Duration.ofDays(40));
		cleanup.deleteExpired();
		var continued = open(draft);
		assertThat(text(continued, "$.status")).isEqualTo("active");
		assertThat(text(continued, "$.state.draft")).isEqualTo(TEXT);
		assertThat(this.<Boolean>json(continued, "$.state.saved_to_history")).isTrue();
		assertThat(continued.body()).as("its task is still its title").doesNotContain("history_title");
		assertThat(practised()).as("counted when it is finished").isZero();

		var emptied = act(continued, "draft", " ");
		assertThat(history("")).as("nothing is left of it").isEmpty();
		assertThat(act(act(emptied, "draft", TEXT), "finish", null).statusCode()).isEqualTo(200);
		assertThat(text(user.get("/practice/history-page"), "$.items[0].status")).isEqualTo("completed");
		assertThat(practised()).isEqualTo(1);
	}

	@Test
	void finishingCanBeRepeatedAfterALostAnswer() throws Exception {
		var draft = act(create("{\"mode\": \"writing\"}"), "draft", TEXT);
		String request = action(draft, "finish", null, UUID.randomUUID().toString());
		var finished = send(draft, request);
		assertThat(finished.statusCode()).as(finished.body()).isEqualTo(200);
		assertThat(text(finished, "$.status")).isEqualTo("completed");
		assertThat(this.<Map<?, ?>>json(finished, "$.state")).isEmpty();
		assertThat(this.<Number>json(finished, "$.archive_id").longValue()).isEqualTo(id(draft));
		assertThat(send(draft, request).body()).isEqualTo(finished.body());
		assertThat(practised()).isEqualTo(1);
		assertError(act(finished, "finish", null), 409, "session_completed");

		clock.advance(PracticeSessions.RECEIPT.plusMinutes(1));
		assertError(send(draft, request), 409, "session_completed");
		cleanup.deleteExpired();
		assertThat(open(draft).statusCode()).isEqualTo(200);
	}

	@Test
	void anUntouchedPracticeIsNeitherCountedNorKept() throws Exception {
		var task = act(create("{\"mode\": \"writing\"}"), "generate", null);
		var finished = act(task, "finish", null);
		assertThat(finished.statusCode()).as(finished.body()).isEqualTo(200);
		assertThat(finished.body()).doesNotContain("archive_id");
		assertError(open(task), 404, "not_found");
		assertThat(history("")).isEmpty();
		assertThat(act(create("{\"mode\": \"chat\"}"), "finish", "yalnız taslak").statusCode()).isEqualTo(200);
		assertThat(titles("mode=chat")).as("an unsent message is still the learner's").containsExactly("yalnız taslak");
		assertThat(practised()).isZero();

		var chat = create("{\"mode\": \"chat\"}");
		clock.advance(Duration.ofHours(23));
		cleanup.deleteExpired();
		assertThat(open(chat).statusCode()).as("it waits for the first words").isEqualTo(200);
		clock.advance(Duration.ofHours(2));
		cleanup.deleteExpired();
		assertThat(rows(chat)).isZero();
		assertThat(rows(task)).isZero();
	}

	@Test
	void requestsSentTogetherFinishOnce() throws Exception {
		var chat = act(create("{\"mode\": \"chat\"}"), "message", "Ieri sono andato al mare");
		String request = action(chat, "finish", "", UUID.randomUUID().toString());
		List<Object> archived = new ArrayList<>();
		for (var response : together(4, client -> client.post("/practice/" + id(chat) + "/actions", request))) {
			assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
			archived.add(json(response, "$.archive_id"));
		}
		assertThat(archived).containsOnly(archived.getFirst());
		assertThat(practised()).isEqualTo(1);
		assertThat(history("")).hasSize(1);
	}

	@Test
	void aKeptWritingIsInTheHistoryAndReadOnly() throws Exception {
		var task = act(create("{\"mode\": \"writing\", \"topic\": \"tatil\"}"), "generate", null);
		long kept = this.<Number>json(act(task, "finish", TEXT), "$.archive_id").longValue();
		assertThat(kept).isPositive();

		var saved = user.get("/practice/" + kept);
		assertThat(text(saved, "$.state.draft")).as("the text sent with finishing").isEqualTo(TEXT);
		assertThat(this.<Boolean>json(saved, "$.state.saved_to_history")).isTrue();
		assertThat(text(saved, "$.state.history_title")).isEqualTo("Una giornata speciale");
		assertError(act(saved, "draft", "altro"), 409, "session_completed");
		assertError(act(saved, "finish", null), 409, "session_completed");

		assertThat(user.post("/practice/" + (-kept) + "/discard", "{}").statusCode()).isEqualTo(204);
		assertThat(user.get("/practice/" + kept).statusCode()).as("leaving late deletes nothing").isEqualTo(200);
		clock.advance(Duration.ofDays(40));
		cleanup.deleteExpired();
		assertThat(user.get("/practice/" + kept).statusCode()).isEqualTo(200);

		assertThat(user.delete("/practice/" + kept).statusCode()).isEqualTo(204);
		assertError(user.get("/practice/" + kept), 404, "not_found");
		assertThat(practised()).as("deleting keeps the statistics").isEqualTo(1);
	}

	@Test
	void aKeptChatCanStillBeAnalysed() throws Exception {
		var chat = act(act(create("{\"mode\": \"chat\"}"), "message", "Ciao!"), "message", "Ieri sono andato al mare");
		var kept = user.get("/practice/" + json(act(chat, "finish", ""), "$.archive_id"));
		assertThat(text(kept, "$.state.history_title")).as("not the greeting").isEqualTo("Ieri sono andato al mare");
		var analysed = act(kept, "evaluate", null);
		assertThat(analysed.statusCode()).as(analysed.body()).isEqualTo(200);
		assertThat(text(analysed, "$.state.feedback.summary")).isNotBlank();
		assertError(act(analysed, "message", "Ancora"), 409, "session_completed");
	}

	@Test
	void theHistoryIsSearchedSortedAndPaged() throws Exception {
		for (String topic : List.of("İstanbul gezisi", "Yemek", "Müzik")) {
			keep("writing", topic);
			clock.advance(Duration.ofSeconds(1));
		}
		keep("chat", "Sohbet");
		assertThat(titles("mode=writing")).containsExactly("Müzik", "Yemek", "İstanbul gezisi");
		assertThat(titles("mode=writing&sort=oldest&page_size=2")).containsExactly("İstanbul gezisi", "Yemek");
		assertThat(titles("mode=writing&page_size=2&page=9")).as("the last page").containsExactly("İstanbul gezisi");
		assertThat(titles("mode=writing&search=istanbul")).containsExactly("İstanbul gezisi");
		assertThat(titles("mode=chat")).containsExactly("Sohbet");
		assertThat(titles("")).hasSize(4);

		var page = user.get("/practice/history-page?mode=writing&page_size=2");
		assertThat(read(page, "$.total").toString()).isEqualTo("3");
		assertThat(read(page, "$.items[0].word_count").toString()).isEqualTo("13");
		assertThat(read(user.get("/practice/history-page?mode=chat"), "$.items[0].message_count").toString()).isEqualTo("2");
		assertThat(user.get("/practice/history-page?mode=listening").statusCode()).isBetween(400, 422);
	}

	@Test
	void aSoundPracticeExpiresAfterHalfAnHourWithoutASignOfLife() throws Exception {
		var sound = create(SOUND);
		assertThat(id(sound)).as("temporary sessions have a negative id").isNegative();
		clock.advance(Duration.ofMinutes(25));
		assertThat(heartbeat(sound).statusCode()).isEqualTo(204);
		clock.advance(Duration.ofMinutes(25));
		cleanup.deleteExpired();
		assertThat(open(sound).statusCode()).isEqualTo(200);

		clock.advance(Duration.ofMinutes(31));
		assertError(heartbeat(sound), 404, "not_found");
		assertError(open(sound), 404, "not_found");
		assertError(act(sound, "finish", null), 404, "not_found");
		cleanup.deleteExpired();
		assertThat(rows(sound)).isZero();
	}

	@Test
	void leavingDeletesOnlyASoundPractice() throws Exception {
		var sound = create(SOUND);
		assertThat(user.post("/practice/" + id(sound) + "/discard", "{}").statusCode()).isEqualTo(204);
		assertThat(rows(sound)).isZero();
		var chat = act(create("{\"mode\": \"chat\"}"), "message", "Ciao");
		for (long left : List.of(id(chat), -id(chat))) {
			assertThat(user.post("/practice/" + left + "/discard", "{}").statusCode()).isEqualTo(204);
		}
		assertThat(open(chat).statusCode()).isEqualTo(200);
		assertThat(practised()).isZero();
	}

	@Test
	void aWordOfAMessageIsExplainedInItsConversationAndCollected() throws Exception {
		var chat = act(create("{\"mode\": \"chat\"}"), "message", "😀 Vado al mare domani");
		String message = text(chat, "$.state.messages[0].id");
		String selection = "{\"message_id\": \"%s\", \"selection\": \"mare\", \"start\": %d, \"end\": %d}";
		var explained = user.post("/practice/" + id(chat) + "/explain", selection.formatted(message, 10, 14));
		assertThat(explained.statusCode()).as(explained.body()).isEqualTo(200);
		assertThat(text(explained, "$.term")).isEqualTo("mare");
		assertThat(text(explained, "$.token")).isNotBlank();
		assertThat(ai.lastInput("reading_explain")).contains("conversation_context", "Con chi sei andato?",
				"\"requested_notebook\":\"vocabulary\"");

		String path = "/practice/" + id(chat) + "/explain";
		assertError(user.post(path, selection.formatted(message, 11, 15)), 400, "invalid_selection");
		assertError(user.post(path, selection.formatted(message, 10, 900)), 400, "invalid_selection");
		assertError(user.post(path, selection.formatted("unknown", 10, 14)), 400, "invalid_selection");
		var writing = create("{\"mode\": \"writing\"}");
		assertError(user.post("/practice/" + id(writing) + "/explain", selection.formatted(message, 10, 14)), 400,
				"invalid_action");
	}

	@Test
	void anotherUserReachesNothing() throws Exception {
		var chat = act(create("{\"mode\": \"chat\"}"), "message", "Ciao a tutti amici");
		String request = action(chat, "message", "Ciao", UUID.randomUUID().toString());
		var stranger = EntryClient.withNewNotebook(port);
		String own = "/practice/" + id(chat);
		assertThat(stranger.browser.get(user.notebook + own).statusCode()).isEqualTo(404);
		assertThat(stranger.browser.post(user.notebook + own + "/actions", request).statusCode()).isEqualTo(404);
		assertThat(stranger.browser.post(user.notebook + own + "/discard", "{}").statusCode()).isEqualTo(404);
		assertThat(stranger.browser.get(user.notebook + "/practice/history-page").statusCode()).isEqualTo(404);
		assertError(stranger.get(own), 404, "not_found");
		assertError(stranger.post(own + "/actions", request), 404, "not_found");
		stranger.post(own + "/discard", "{}");
		assertThat(open(chat).statusCode()).isEqualTo(200);
	}

	@Test
	void wrongRequestsAreRefused() throws Exception {
		for (String body : List.of("{}", "{\"mode\": \"grammar\"}", "{\"mode\": \"chat\", \"level\": \"D1\"}",
				"{\"mode\": \"chat\", \"source\": \"other\"}")) {
			assertThat(create(body).statusCode()).as(body).isBetween(400, 422);
		}
		var chat = create("{\"mode\": \"chat\"}");
		assertThat(send(chat, "{\"revision\": 0, \"action\": \"draft\"}").statusCode()).isBetween(400, 422);
		assertError(act(chat, "transcript", "x"), 400, "invalid_action");
	}

	private void keep(String mode, String topic) throws Exception {
		var created = create(JSON.writeValueAsString(Map.of("mode", mode, "topic", topic)));
		if ("chat".equals(mode)) {
			created = act(created, "message", TEXT);
		}
		assertThat(act(created, "finish", "chat".equals(mode) ? "" : TEXT).statusCode()).isEqualTo(200);
	}

	private List<String> titles(String query) throws Exception {
		return read(user.get("/practice/history-page?" + query), "$.items[*].title");
	}

	private List<Object> history(String query) throws Exception {
		return read(user.get("/practice/history-page?" + query), "$.items");
	}

	private HttpResponse<String> create(String json) throws Exception {
		return user.post("/practice", json);
	}

	private HttpResponse<String> open(HttpResponse<String> session) throws Exception {
		return user.get("/practice/" + id(session));
	}

	private HttpResponse<String> heartbeat(HttpResponse<String> session) throws Exception {
		return user.post("/practice/" + id(session) + "/heartbeat", "{}");
	}

	/** Continues the session where the given answer left it. */
	private HttpResponse<String> act(HttpResponse<String> session, String action, String text) throws Exception {
		return send(session, action(session, action, text, UUID.randomUUID().toString()));
	}

	private HttpResponse<String> send(HttpResponse<String> session, String request) throws Exception {
		return user.post("/practice/" + id(session) + "/actions", request);
	}

	private static String action(HttpResponse<String> session, String action, String text, String requestId) {
		Map<String, Object> request = new LinkedHashMap<>();
		request.put("request_id", requestId);
		request.put("revision", read(session, "$.revision"));
		request.put("action", action);
		if (text != null) {
			request.put("text", text);
		}
		return JSON.writeValueAsString(request);
	}

	private static long id(HttpResponse<String> session) {
		return ((Number) read(session, "$.id")).longValue();
	}

	private int rows(HttpResponse<String> session) {
		return jdbc.sql("select count(*) from practice_sessions where id = ?")
			.param(Math.abs(id(session)))
			.query(Integer.class)
			.single();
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

	private interface Call {

		HttpResponse<String> send(EntryClient client) throws Exception;

	}

	/** Sends the same request at once from several tabs of the user's session. */
	private List<HttpResponse<String>> together(int tabs, Call call) throws Exception {
		var start = new CountDownLatch(1);
		try (var pool = Executors.newFixedThreadPool(tabs)) {
			List<Future<HttpResponse<String>>> sent = new ArrayList<>();
			for (int i = 0; i < tabs; i++) {
				var browser = new BrowserClient(port);
				browser.cookies.putAll(user.browser.cookies);
				var tab = EntryClient.forNotebook(browser, user.notebook.substring("/api/notebooks/".length()));
				sent.add(pool.submit(() -> {
					start.await();
					return call.send(tab);
				}));
			}
			start.countDown();
			List<HttpResponse<String>> responses = new ArrayList<>();
			for (var response : sent) {
				responses.add(response.get());
			}
			return responses;
		}
	}

}
