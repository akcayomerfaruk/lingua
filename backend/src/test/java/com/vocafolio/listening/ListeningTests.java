package com.vocafolio.listening;

import static com.vocafolio.ApiAssertions.assertError;
import static com.vocafolio.ApiAssertions.read;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import com.vocafolio.MutableClock;
import com.vocafolio.MutableClockConfiguration;
import com.vocafolio.TestcontainersConfiguration;
import com.vocafolio.ai.FakeAi;
import com.vocafolio.entry.EntryClient;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = { "vocafolio.notebooks.cleanup-cron=-",
		"vocafolio.practice.cleanup-cron=-", "vocafolio.listening.cleanup-cron=-" })
@Import({ TestcontainersConfiguration.class, FakeAi.class, MutableClockConfiguration.class })
class ListeningTests {

	private static final String MINUTE = """
			{"level": "B1", "topic": "tatil", "listening_options": {"duration_seconds": 60, "theme": "daily", "format": "story"}}""";

	private static final String FIVE_MINUTES = """
			{"listening_options": {"duration_seconds": 300, "theme": "auto", "format": "auto"}}""";

	@LocalServerPort
	int port;

	@Autowired
	FakeAi ai;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	MutableClock clock;

	@Autowired
	ListeningCleanup cleanup;

	EntryClient user;

	@BeforeEach
	void prepare() throws Exception {
		ai.reset();
		BrowserListenings.answerWith(ai);
		user = EntryClient.withNewNotebook(port);
	}

	@Test
	void aShortListeningIsWrittenReadAloudAndThenShown() throws Exception {
		var created = create(MINUTE);
		assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
		var written = act(created, "\"action\": \"generate\"");
		assertThat(written.statusCode()).as(written.body()).isEqualTo(200);
		assertThat(ai.operations()).containsExactly("listening_text", "listening_audit");
		assertThat(ai.lastInput("listening_text")).contains("\"level\":\"B1\"", "tatil", "\"min_words\":110",
				"\"max_words\":160", "\"theme\":\"daily\"", "\"target\":\"Italian\"");
		assertThat(titles("")).as("not shown before it has sound").isEmpty();
		assertThat(audio(written).statusCode()).isEqualTo(404);

		var sound = createAudio(written);
		assertThat(sound.statusCode()).isEqualTo(200);
		assertThat(ai.spoken()).singleElement()
			.asString()
			.startsWith("Una giornata al mare.\n\nMarco va al mare")
			.as("the title is read first");
		assertThat(ai.voices()).containsExactly("gemini-3.8-flash-lite-tts");
		var stored = audio(written);
		assertThat(stored.headers().firstValue("Content-Type")).hasValue("audio/wav");
		assertThat(stored.headers().firstValue("Cache-Control")).hasValueSatisfying(value -> assertThat(value).contains("no-store"));
		assertThat(stored.body()).isEqualTo(FakeAi.tone(1).file());

		createAudio(written);
		assertThat(ai.spoken()).as("read aloud only once").hasSize(1);
		assertThat(titles("")).containsExactly("Una giornata al mare");
		var item = user.get("/listening/history-page");
		assertThat(read(item, "$.items[0].audio_duration_seconds").toString()).isEqualTo("1.0");
		assertThat(read(item, "$.items[0].question_count").toString()).isEqualTo("4");
		assertThat(item.body()).doesNotContain("\"correct\"");
		assertError(act(open(written), "\"action\": \"generate\""), 409, "already_generated");
	}

	@Test
	void answersStayOnTheServerUntilTheirQuestionIsChecked() throws Exception {
		var ready = prepared(MINUTE);
		assertThat(ready.body()).doesNotContain("\"answer\"", "Açıklama", "Doğru", "\"evidence\"");
		var first = act(ready, "\"action\": \"listening_answer\", \"question_index\": 1, \"option_index\": 2");
		assertThat(first.statusCode()).as(first.body()).isEqualTo(200);
		assertThat(first.body()).contains("Açıklama 2", "Doğru 2").doesNotContain("Açıklama 1", "Açıklama 3");
		assertThat(this.<Boolean>json(first, "$.state.listening_checks['1'].correct")).isFalse();

		var again = act(ready, "\"action\": \"listening_answer\", \"question_index\": 1, \"option_index\": 2");
		assertThat(again.statusCode()).as("the same answer sent twice").isEqualTo(200);
		assertError(act(first, "\"action\": \"listening_answer\", \"question_index\": 1, \"option_index\": 0"), 409,
				"invalid_answers");
		assertError(act(first, "\"action\": \"listening_answer\", \"question_index\": 2, \"option_index\": 3"), 400,
				"invalid_answers");
		assertError(act(ready, "\"action\": \"listening_answer\", \"question_index\": 2, \"option_index\": 0"), 409,
				"stale_session");
		assertThat(practised()).isZero();

		var latest = first;
		for (int question : List.of(0, 2, 3)) {
			latest = act(latest, "\"action\": \"listening_answer\", \"question_index\": %d, \"option_index\": 0".formatted(question));
		}
		assertThat(this.<String>json(latest, "$.status")).isEqualTo("completed");
		assertThat(this.<List<Boolean>>json(latest, "$.state.results[*].correct")).containsExactly(true, false, true, true);
		assertThat(read(user.get("/listening/history-page"), "$.items[0].correct").toString()).isEqualTo("3");
		assertThat(practised()).isEqualTo(1);
	}

	@Test
	void thePlaceInTheAudioAndTheChoicesAreRemembered() throws Exception {
		var ready = prepared(MINUTE);
		var saved = act(ready, "\"action\": \"listening_progress\", \"position\": 12.5, \"speed\": 0.75, \"selections\": [2, null, 1, null]");
		assertThat(saved.statusCode()).as(saved.body()).isEqualTo(200);
		var checked = act(saved, "\"action\": \"listening_answer\", \"question_index\": 0, \"option_index\": 0");
		var later = act(checked, "\"action\": \"listening_progress\", \"selections\": [1, 1, null, null]");
		assertThat(this.<List<Integer>>json(open(ready), "$.state.selections")).as("a checked answer stays")
			.containsExactly(0, 1, null, null);
		assertThat(this.<Double>json(open(ready), "$.state.audio_position")).isEqualTo(12.5);
		assertThat(this.<Double>json(open(ready), "$.state.audio_speed")).isEqualTo(0.75);
		assertError(act(later, "\"action\": \"listening_progress\", \"selections\": [0]"), 400, "invalid_answers");
		assertError(act(later, "\"action\": \"listening_progress\", \"selections\": [9, 0, 0, 0]"), 400, "invalid_answers");
		assertThat(act(later, "\"action\": \"listening_progress\", \"position\": -1").statusCode()).isBetween(400, 422);

		var latest = later;
		for (int question = 1; question < 4; question++) {
			latest = act(latest, "\"action\": \"listening_answer\", \"question_index\": %d, \"option_index\": 0".formatted(question));
		}
		assertThat(act(latest, "\"action\": \"listening_progress\", \"position\": 3").statusCode())
			.as("a finished listening can be played again")
			.isEqualTo(200);
		assertError(act(open(latest), "\"action\": \"listening_progress\", \"selections\": [0, 0, 0, 0]"), 409, "session_completed");
	}

	@Test
	void aLongListeningGetsItsQuestionsAfterTheRightAudio() throws Exception {
		ai.speakFor(text -> text.contains("Di nuovo") ? 290 : 200);
		var written = act(create(FIVE_MINUTES), "\"action\": \"generate\"");
		assertThat(ai.operations()).containsExactly("listening_passage");
		assertThat(this.<Boolean>json(written, "$.state.listening_questions_pending")).isTrue();
		assertError(act(written, "\"action\": \"listening_questions\""), 400, "invalid_action");

		assertThat(createAudio(written).statusCode()).isEqualTo(200);
		assertThat(ai.spoken()).as("the first was 100 seconds too short").hasSize(2);
		assertThat(ai.lastInput("listening_passage_length")).contains("too short", "\"previous_seconds\":200");
		assertThat(titles("")).as("still without questions").isEmpty();
		var spoken = open(written);
		assertThat(spoken.body()).contains("Di nuovo.").doesNotContain("listening_duration_check");

		var ready = act(spoken, "\"action\": \"listening_questions\"");
		assertThat(ready.statusCode()).as(ready.body()).isEqualTo(200);
		assertThat(ready.body()).doesNotContain("listening_questions_pending");
		assertThat(this.<List<?>>json(ready, "$.state.material.questions")).hasSize(4);
		assertThat(titles("")).hasSize(1);
		assertThat(act(ready, "\"action\": \"listening_questions\"").statusCode()).as("asked again").isEqualTo(200);
		assertThat(ai.operations().stream().filter("listening_questions"::equals)).hasSize(1);
		var checked = act(ready, "\"action\": \"listening_answer\", \"question_index\": 0, \"option_index\": 0");
		assertThat(this.<String>json(checked, "$.state.material.questions[0].evidence")).as("the second sentence")
			.isEqualTo("Marco va al mare con sua sorella.");
	}

	@Test
	void theCloserAudioIsKeptAndItsLengthReported() throws Exception {
		ai.speakFor(text -> text.contains("Di nuovo") ? 100 : 180);
		var written = act(create(FIVE_MINUTES), "\"action\": \"generate\"");
		assertThat(createAudio(written).statusCode()).isEqualTo(200);
		var state = open(written);
		assertThat(read(state, "$.state.listening_duration_check.target").toString()).isEqualTo("300");
		assertThat(read(state, "$.state.listening_duration_check.actual").toString()).isEqualTo("180");
		assertThat(state.body()).doesNotContain("Di nuovo");

		var calls = new AtomicInteger();
		ai.answer("listening_passage_length", request -> {
			calls.incrementAndGet();
			throw FakeAi.quotaExceeded();
		});
		var other = act(create(FIVE_MINUTES), "\"action\": \"generate\"");
		assertThat(createAudio(other).statusCode()).as("the first audio is good enough").isEqualTo(200);
		assertThat(calls).hasValue(1);
	}

	@Test
	void anOwnTextIsKeptWordForWord() throws Exception {
		String text = "Oggi piove. Resto a casa e leggo un libro.";
		var ready = prepared("{\"material\": \"%s\", \"listening_title\": \"Pioggia\", \"level\": \"\"}".formatted(text));
		assertThat(this.<String>json(ready, "$.state.material.passage")).isEqualTo(text);
		assertThat(this.<String>json(ready, "$.state.material.title")).isEqualTo("Pioggia");
		assertThat(ai.operations()).containsExactly("listening_own_text", "listening_audit");
		assertThat(ai.lastInput("listening_own_text")).doesNotContain("\"level\"", "min_words");
		assertThat(titles("search=PIOGG")).containsExactly("Pioggia");
	}

	@Test
	void aTextOfTheWrongLengthIsRepairedOnceThenRefused() throws Exception {
		ai.answer("listening_text", request -> BrowserListenings.material("Titolo", BrowserListenings.text(30)));
		var created = create(MINUTE);
		assertError(act(created, "\"action\": \"generate\""), 503, "listening_duration_unmet");
		assertThat(ai.operations()).containsExactly("listening_text", "listening_text");
		assertThat(ai.lastInput("listening_text")).contains("Use 110-160 words");

		ai.answer("listening_text", request -> {
			throw FakeAi.quotaExceeded();
		});
		assertError(act(created, "\"action\": \"generate\""), 503, "quota_exceeded");
		assertThat(ai.operations()).as("no repair without quota").hasSize(3);
	}

	@Test
	void theCheckMayCorrectExplanationsButNothingElse() throws Exception {
		ai.answer("listening_audit", request -> """
				{"valid": true, "issues": [], "edits": [{"field": "questions.0.option_feedback.1", "text": "Düzeltilmiş"}]}""");
		var checked = act(prepared(MINUTE), "\"action\": \"listening_answer\", \"question_index\": 0, \"option_index\": 1");
		assertThat(this.<List<String>>json(checked, "$.state.material.questions[0].option_feedback"))
			.containsExactly("Doğru 1", "Düzeltilmiş", "Bu da değil 1");

		ai.answer("listening_audit", request -> """
				{"valid": true, "issues": [], "edits": [{"field": "passage", "text": "Altro"}]}""");
		assertError(act(create(MINUTE), "\"action\": \"generate\""), 503, "invalid_response");
	}

	@Test
	void theVoiceModelIsChosenInTheSettings() throws Exception {
		var chosen = user.browser.put("/api/ai/models/selected-speech", "{\"model\": \"gemini-3.8-flash-tts\"}");
		assertThat(chosen.statusCode()).as(chosen.body()).isEqualTo(200);
		assertThat(this.<String>json(chosen, "$.selected_speech_model")).isEqualTo("gemini-3.8-flash-tts");
		assertThat(this.<String>json(chosen, "$.selected_model")).as("the text model is still the default")
			.isEqualTo(json(chosen, "$.default_model"));
		assertThat(user.browser.put("/api/ai/models/selected-speech", "{\"model\": \"gemini-3.8-flash\"}").statusCode())
			.as("a text model cannot speak")
			.isBetween(400, 422);
		prepared(MINUTE);
		assertThat(ai.voices()).containsExactly("gemini-3.8-flash-tts");
	}

	@Test
	void twoRequestsAtOnceReadTheTextOnce() throws Exception {
		var written = act(create(MINUTE), "\"action\": \"generate\"");
		try (var threads = Executors.newFixedThreadPool(3)) {
			var requests = List.of(threads.submit(() -> createAudio(written)), threads.submit(() -> createAudio(written)),
					threads.submit(() -> createAudio(written)));
			for (var request : requests) {
				assertThat(request.get().statusCode()).isEqualTo(200);
			}
		}
		assertThat(ai.spoken()).hasSize(1);
	}

	@Test
	void anAbandonedPreparationIsDeletedAfterADay() throws Exception {
		var written = act(create(MINUTE), "\"action\": \"generate\"");
		prepared(MINUTE);
		clock.advance(Duration.ofHours(23));
		cleanup.deleteAbandoned();
		assertThat(open(written).statusCode()).isEqualTo(200);
		clock.advance(Duration.ofHours(2));
		cleanup.deleteAbandoned();
		assertError(open(written), 404, "not_found");
		assertThat(titles("")).hasSize(1);
	}

	@Test
	void theHistoryIsSortedPagedAndDeletedFrom() throws Exception {
		for (String title : List.of("Uno", "Due", "Tre")) {
			prepared("{\"material\": \"Oggi piove molto.\", \"listening_title\": \"%s\"}".formatted(title));
			clock.advance(Duration.ofSeconds(1));
		}
		assertThat(titles("page_size=2")).containsExactly("Tre", "Due");
		assertThat(titles("page_size=2&page=7")).as("the last page").containsExactly("Uno");
		assertThat(titles("sort=oldest")).containsExactly("Uno", "Due", "Tre");
		Object id = read(user.get("/listening/history-page"), "$.items[0].id");
		assertThat(user.delete("/listening/" + id).statusCode()).isEqualTo(204);
		assertError(user.get("/listening/" + id), 404, "not_found");
		assertThat(titles("")).containsExactly("Due", "Uno");
		assertThat(jdbc.sql("select count(*) from listening_audio where listening_id = ?").param(((Number) id).longValue())
			.query(Integer.class).single()).isZero();
	}

	@Test
	void anotherUserReachesNothing() throws Exception {
		var ready = prepared(MINUTE);
		var stranger = EntryClient.withNewNotebook(port);
		String own = "/listening/" + read(ready, "$.id");
		for (String base : List.of(user.notebook, stranger.notebook)) {
			assertThat(stranger.browser.get(base + own).statusCode()).isEqualTo(404);
			assertThat(stranger.browser.getBytes(base + own + "/audio").statusCode()).isEqualTo(404);
			assertThat(stranger.browser.post(base + own + "/audio", "").statusCode()).isEqualTo(404);
			assertThat(stranger.browser.post(base + own + "/actions", "{\"revision\": 0, \"action\": \"generate\"}").statusCode()).isEqualTo(404);
			assertThat(stranger.browser.delete(base + own).statusCode()).isEqualTo(404);
		}
		assertThat(open(ready).statusCode()).isEqualTo(200);
	}

	@Test
	void wrongRequestsAreRefused() throws Exception {
		for (String body : List.of("{\"level\": \"D1\"}", "{\"listening_options\": {\"duration_seconds\": 9, \"theme\": \"auto\", \"format\": \"auto\"}}",
				"{\"listening_options\": {\"duration_seconds\": 60, \"theme\": \"other\", \"format\": \"auto\"}}")) {
			assertThat(create(body).statusCode()).as(body).isBetween(400, 422);
		}
		assertError(user.post("/listening/" + read(create("{}"), "$.id") + "/audio", ""), 400, "invalid_action");
	}

	private HttpResponse<String> prepared(String request) throws Exception {
		var written = act(create(request), "\"action\": \"generate\"");
		assertThat(written.statusCode()).as(written.body()).isEqualTo(200);
		assertThat(createAudio(written).statusCode()).isEqualTo(200);
		return open(written);
	}

	private HttpResponse<String> create(String json) throws Exception {
		return user.post("/listening", json);
	}

	private HttpResponse<String> open(HttpResponse<String> listening) throws Exception {
		return user.get("/listening/" + read(listening, "$.id"));
	}

	private HttpResponse<String> act(HttpResponse<String> listening, String fields) throws Exception {
		return user.post("/listening/" + read(listening, "$.id") + "/actions",
				"{\"revision\": %s, %s}".formatted(read(listening, "$.revision").toString(), fields));
	}

	private HttpResponse<String> createAudio(HttpResponse<String> listening) throws Exception {
		return user.post("/listening/" + read(listening, "$.id") + "/audio", "");
	}

	private HttpResponse<byte[]> audio(HttpResponse<String> listening) throws Exception {
		return user.browser.getBytes(user.notebook + "/listening/" + read(listening, "$.id") + "/audio");
	}

	private List<String> titles(String query) throws Exception {
		return read(user.get("/listening/history-page?" + query), "$.items[*].title");
	}

	private int practised() throws Exception {
		return jdbc.sql("select count(*) from practice_records where notebook_id = ? and mode = 'LISTENING'")
			.param(Long.valueOf(user.notebook.substring(user.notebook.lastIndexOf('/') + 1)))
			.query(Integer.class)
			.single();
	}

	private <T> T json(HttpResponse<String> response, String path) {
		return read(response, path);
	}

}
