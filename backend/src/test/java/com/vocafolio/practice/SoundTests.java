package com.vocafolio.practice;

import static com.vocafolio.ApiAssertions.assertError;
import static com.vocafolio.ApiAssertions.read;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import com.vocafolio.MutableClock;
import com.vocafolio.MutableClockConfiguration;
import com.vocafolio.TestcontainersConfiguration;
import com.vocafolio.ai.FakeAi;
import com.vocafolio.common.WavAudio;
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
class SoundTests {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private static final String OWN = "😀 Oggi piove. Vado al mare.";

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
		BrowserSound.answerWith(ai);
		BrowserReadings.answerWith(ai);
		user = EntryClient.withNewNotebook(port);
	}

	@Test
	void aTextIsWrittenAndReadAloudAsAWholeOrBySentence() throws Exception {
		var created = create(Map.of("mode", "shadowing", "level", "A2", "sound_focus", "sounds", "sound_target", "gatto"));
		assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
		assertThat(this.<List<?>>json(created, "$.state.sound.segments")).isEmpty();
		assertError(createAudio(created, "all"), 400, "invalid_selection");

		var written = act(created, "generate");
		assertThat(written.statusCode()).as(written.body()).isEqualTo(200);
		assertThat(ai.operations()).containsExactly("sound_text", "sound_text_review");
		assertThat(ai.lastInput("sound_text")).contains("\"sound_focus\":\"sounds\"", "\"sound_target\":\"gatto\"", "\"level\":\"A2\"");
		assertThat(this.<List<String>>json(written, "$.state.sound.segments[*].text"))
			.containsExactly("Il gatto dorme sul letto.", "La gatta beve il latte!");
		assertThat(this.<String>json(written, "$.state.sound.focus_note")).isEqualTo("Çift ünsüzleri uzat.");
		assertThat(this.<Boolean>json(written, "$.has_audio")).isFalse();
		assertError(act(written, "generate"), 409, "already_generated");
		assertError(act(written, "message"), 400, "invalid_action");

		String second = json(written, "$.state.sound.segments[1].id");
		assertThat(audio(written, second).statusCode()).isEqualTo(404);
		assertThat(createAudio(written, second).statusCode()).isEqualTo(200);
		assertThat(createAudio(written, second).statusCode()).isEqualTo(200);
		assertThat(ai.spoken()).containsExactly("La gatta beve il latte!");
		assertThat(audio(written, second).body()).isEqualTo(FakeAi.tone(1).file());
		assertThat(this.<Boolean>json(open(written), "$.has_audio")).as("only one sentence is ready").isFalse();
		assertThat(createAudio(written, "all").statusCode()).isEqualTo(200);
		assertThat(this.<Boolean>json(open(written), "$.has_audio")).isTrue();
		assertThat(this.<List<String>>json(open(written), "$.state.sound_ready")).containsExactlyInAnyOrder("all", second);
		assertError(createAudio(written, "unknown-3"), 400, "invalid_selection");
	}

	@Test
	void aRejectedTextIsRepairedOnceThenRefused() throws Exception {
		ai.answer("sound_text_review", request -> "{\"valid\": false, \"issues\": [\"Unnatural\"]}");
		assertError(act(create(Map.of("mode", "pronunciation")), "generate"), 503, "invalid_response");
		assertThat(ai.operations()).hasSize(4);
		assertThat(ai.lastInput("sound_text")).contains("Unnatural");
	}

	@Test
	void anOwnTextIsSplitByCodePointsAndItsWordsExplained() throws Exception {
		var session = create(Map.of("mode", "shadowing", "material", OWN));
		assertThat(this.<String>json(session, "$.state.material.title")).isEqualTo(OWN);
		assertThat(this.<List<Integer>>json(session, "$.state.sound.segments[*].start")).containsExactly(0, 14);
		assertThat(this.<List<Integer>>json(session, "$.state.sound.segments[*].end")).containsExactly(13, 27);
		assertError(create(Map.of("mode", "shadowing", "material", "a".repeat(3001))), 400, "invalid_selection");

		String selection = "{\"message_id\": \"%s\", \"selection\": \"mare\", \"start\": 22, \"end\": 26}";
		var explained = user.post("/practice/" + id(session) + "/explain",
				selection.formatted(this.<String>json(session, "$.state.sound.id")));
		assertThat(explained.statusCode()).as(explained.body()).isEqualTo(200);
		assertThat(this.<String>json(explained, "$.term")).isEqualTo("mare");
		assertError(user.post("/practice/" + id(session) + "/explain", selection.formatted("other")), 400, "invalid_selection");
	}

	@Test
	void aRecordingIsStoredOnceListenedToAndKept() throws Exception {
		var session = create(Map.of("mode", "pronunciation", "material", OWN));
		String reference = json(session, "$.state.sound.id");
		String sentence = json(session, "$.state.sound.segments[0].id");
		String take = UUID.randomUUID().toString();
		byte[] file = FakeAi.tone(2).file();
		assertError(record(session, take, sentence, reference, file), 409, "reference_not_ready");
		createAudio(session, sentence);
		assertError(record(session, take, sentence, "another-text", file), 409, "stale_session");

		var saved = record(session, take, sentence, reference, file);
		assertThat(saved.statusCode()).as(saved.body()).isEqualTo(200);
		assertThat(record(session, take, sentence, reference, file).body()).as("sent again").isEqualTo(saved.body());
		assertError(record(session, take, sentence, reference, FakeAi.tone(3).file()), 409, "stale_session");
		assertThat(read(saved, "$[0].duration").toString()).isEqualTo("2.0");
		assertThat(this.<String>json(saved, "$[0].client_id")).isEqualTo(take);
		assertThat(saved.body()).doesNotContain("audio_hash");

		String path = "/practice/" + id(session) + "/recordings/" + read(saved, "$[0].id");
		var sound = user.browser.getBytes(user.notebook + path);
		assertThat(sound.body()).isEqualTo(file);
		var reviewed = user.post(path + "/evaluate", "");
		assertThat(reviewed.statusCode()).as(reviewed.body()).isEqualTo(200);
		assertThat(this.<String>json(reviewed, "$[0].analysis.status")).isEqualTo("reviewed");
		assertThat(this.<String>json(reviewed, "$[0].analysis.reference")).isEqualTo("😀 Oggi piove.");
		assertThat(ai.operations()).containsExactly("pronunciation_feedback", "pronunciation_audit");
		assertThat(ai.lastRecording("pronunciation_feedback")).isEqualTo(file);
		assertThat(ai.lastRecording("pronunciation_audit")).as("the check hears it too").isEqualTo(file);
		user.post(path + "/evaluate", "");
		assertThat(ai.operations()).as("not listened to twice").hasSize(2);

		var finished = act(open(session), "archive_finish");
		assertThat(finished.statusCode()).as(finished.body()).isEqualTo(200);
		assertThat(practised("PRONUNCIATION")).isEqualTo(1);
		String kept = "/practice/" + read(finished, "$.archive_id");
		assertThat(this.<List<?>>json(user.get(kept + "/recordings"), "$")).hasSize(1);
		assertThat(this.<List<String>>json(user.get(kept), "$.state.sound_ready")).containsExactly(sentence);
		assertThat(user.browser.getBytes(user.notebook + kept + "/audio?segment=" + sentence).statusCode()).isEqualTo(200);
		assertError(user.post(kept + "/audio?segment=all", ""), 409, "session_completed");
		assertError(user.delete(kept + "/recordings/" + read(saved, "$[0].id")), 409, "session_completed");
		var page = user.get("/practice/history-page?mode=pronunciation");
		assertThat(this.<String>json(page, "$.items[0].title")).isEqualTo(OWN);
		assertThat(read(page, "$.items[0].word_count").toString()).isEqualTo("6");

		assertThat(user.delete(kept).statusCode()).isEqualTo(204);
		assertThat(count("practice_takes", session)).isZero();
		assertThat(count("practice_audio", session)).isZero();
	}

	@Test
	void unusableRecordingsAreRefused() throws Exception {
		var session = create(Map.of("mode", "pronunciation", "material", OWN));
		String reference = json(session, "$.state.sound.id");
		createAudio(session, "all");
		assertError(record(session, "a", "all", reference, "not a sound".getBytes()), 400, "invalid_audio");
		assertError(record(session, "a", "all", reference, new byte[0]), 400, "invalid_audio");
		assertError(record(session, "a", "all", reference, new WavAudio(24000, new byte[9600]).file()), 400, "invalid_audio");
		assertError(record(session, "a", "all", reference, FakeAi.tone(61).file()), 400, "invalid_audio");
		assertError(record(session, "a", "all", reference, new byte[5_000_001]), 413, "invalid_audio");
		assertThat(record(session, "no spaces", "all", reference, FakeAi.tone(1).file()).statusCode()).isBetween(400, 422);

		var silent = record(session, "quiet", "all", reference, new WavAudio(24000, new byte[48000]).file());
		assertThat(this.<Boolean>json(silent, "$[0].silent")).isTrue();
		String path = "/practice/" + id(session) + "/recordings/";
		assertError(user.post(path + read(silent, "$[0].id") + "/evaluate", ""), 400, "recording_silent");
		assertThat(ai.operations()).isEmpty();

		for (int i = 1; i < 5; i++) {
			assertThat(record(session, "take-" + i, "all", reference, FakeAi.tone(1).file()).statusCode()).isEqualTo(200);
		}
		assertError(record(session, "take-5", "all", reference, FakeAi.tone(1).file()), 400, "recording_limit");
		assertThat(user.delete(path + read(silent, "$[0].id")).statusCode()).isEqualTo(204);
		assertThat(this.<List<String>>json(record(session, "take-5", "all", reference, FakeAi.tone(1).file()), "$[*].client_id"))
			.as("newest first")
			.containsExactly("take-5", "take-4", "take-3", "take-2", "take-1");
	}

	@Test
	void recordingsSentAtOnceDoNotPassTheLimit() throws Exception {
		var session = create(Map.of("mode", "pronunciation", "material", OWN));
		String reference = json(session, "$.state.sound.id");
		createAudio(session, "all");
		try (var threads = Executors.newFixedThreadPool(8)) {
			List<Future<HttpResponse<String>>> sent = new ArrayList<>();
			for (int i = 0; i < 8; i++) {
				String take = "take-" + i;
				sent.add(threads.submit(() -> record(session, take, "all", reference, FakeAi.tone(1).file())));
			}
			int stored = 0;
			for (var response : sent) {
				stored += response.get().statusCode() == 200 ? 1 : 0;
			}
			assertThat(stored).isEqualTo(5);
		}
		assertThat(count("practice_takes", session)).isEqualTo(5);
	}

	@Test
	void feedbackMustQuoteTheReferenceAndPassTheSecondListening() throws Exception {
		var session = create(Map.of("mode", "pronunciation", "material", OWN));
		createAudio(session, "all");
		var saved = record(session, "a", "all", json(session, "$.state.sound.id"), FakeAi.tone(1).file());
		String path = "/practice/" + id(session) + "/recordings/" + read(saved, "$[0].id") + "/evaluate";
		ai.answer("pronunciation_feedback", request -> BrowserSound.feedback("Inventato testo", true));
		assertError(user.post(path, ""), 503, "invalid_response");
		BrowserSound.answerWith(ai);
		ai.answer("pronunciation_audit", request -> BrowserSound.feedback(OWN, false));
		assertError(user.post(path, ""), 503, "invalid_response");
		assertThat(user.get("/practice/" + id(session) + "/recordings").body()).doesNotContain("analysis");
	}

	@Test
	void switchingTheAreaKeepsTheTextAndItsAudio() throws Exception {
		var shadowing = act(create(Map.of("mode", "shadowing", "sound_focus", "stress")), "generate");
		String sentence = json(shadowing, "$.state.sound.segments[0].id");
		createAudio(shadowing, sentence);
		var pronunciation = create(Map.of("mode", "pronunciation", "parent_id", id(shadowing), "level", "A2"));
		assertThat(pronunciation.statusCode()).as(pronunciation.body()).isEqualTo(201);
		assertThat(this.<List<String>>json(pronunciation, "$.state.sound_ready")).containsExactly(sentence);
		assertThat(this.<String>json(pronunciation, "$.state.sound.focus")).isEqualTo("stress");
		assertThat(audio(pronunciation, sentence).statusCode()).isEqualTo(200);
		assertThat(ai.spoken()).hasSize(1);

		assertError(create(Map.of("mode", "pronunciation", "parent_id", id(pronunciation))), 400, "invalid_action");
		assertError(create(Map.of("mode", "shadowing", "parent_id", 999999)), 404, "not_found");
		assertThat(user.post("/practice/" + id(shadowing) + "/discard", "{}").statusCode()).isEqualTo(204);
		assertThat(audio(pronunciation, sentence).statusCode()).isEqualTo(200);
	}

	@Test
	void shadowingCountsWithAudioAndPronunciationWithARecording() throws Exception {
		act(create(Map.of("mode", "shadowing", "material", OWN)), "finish");
		var heard = create(Map.of("mode", "shadowing", "material", OWN));
		createAudio(heard, "all");
		assertThat(practised("SHADOWING")).isZero();
		assertThat(act(heard, "finish").statusCode()).isEqualTo(200);
		assertThat(practised("SHADOWING")).isEqualTo(1);
		assertThat(count("practice_audio", heard)).as("not kept, so the sound is deleted").isZero();

		var silent = create(Map.of("mode", "pronunciation", "material", OWN));
		createAudio(silent, "all");
		act(silent, "finish");
		assertThat(practised("PRONUNCIATION")).isZero();
	}

	@Test
	void soundIsGoneWithItsSession() throws Exception {
		var session = create(Map.of("mode", "pronunciation", "material", OWN));
		createAudio(session, "all");
		record(session, "a", "all", json(session, "$.state.sound.id"), FakeAi.tone(1).file());
		clock.advance(Duration.ofMinutes(31));
		assertError(createAudio(session, "all"), 404, "not_found");
		cleanup.deleteExpired();
		assertThat(count("practice_audio", session) + count("practice_takes", session)).isZero();
	}

	@Test
	void anotherUserReachesNothingAndOtherAreasHaveNoSound() throws Exception {
		var session = create(Map.of("mode", "pronunciation", "material", OWN));
		createAudio(session, "all");
		var saved = record(session, "a", "all", json(session, "$.state.sound.id"), FakeAi.tone(1).file());
		var stranger = EntryClient.withNewNotebook(port);
		String own = "/practice/" + id(session);
		for (String base : List.of(user.notebook, stranger.notebook)) {
			for (String path : List.of("/audio", "/recordings", "/recordings/" + read(saved, "$[0].id"))) {
				assertThat(stranger.browser.getBytes(base + own + path).statusCode()).as(path).isEqualTo(404);
			}
			assertThat(stranger.browser.post(base + own + "/recordings/" + read(saved, "$[0].id") + "/evaluate", "").statusCode()).isEqualTo(404);
			assertThat(stranger.browser.delete(base + own + "/recordings/" + read(saved, "$[0].id")).statusCode()).isEqualTo(404);
		}
		var other = create(Map.of("mode", "pronunciation", "material", OWN));
		assertThat(user.get("/practice/" + id(other) + "/recordings/" + read(saved, "$[0].id")).statusCode())
			.as("a recording of another practice")
			.isEqualTo(404);
		assertError(createAudio(create(Map.of("mode", "chat")), "all"), 400, "invalid_action");
		assertError(user.get("/practice/" + id(create(Map.of("mode", "shadowing", "material", OWN))) + "/recordings"), 400,
				"invalid_action");
	}

	private HttpResponse<String> create(Map<String, Object> request) throws Exception {
		return user.post("/practice", JSON.writeValueAsString(request));
	}

	private HttpResponse<String> open(HttpResponse<String> session) throws Exception {
		return user.get("/practice/" + id(session));
	}

	private HttpResponse<String> act(HttpResponse<String> session, String action) throws Exception {
		return user.post("/practice/" + id(session) + "/actions", JSON.writeValueAsString(Map.of("request_id",
				UUID.randomUUID().toString(), "revision", this.<Integer>json(session, "$.revision"), "action", action)));
	}

	private HttpResponse<String> createAudio(HttpResponse<String> session, String segment) throws Exception {
		return user.post("/practice/" + id(session) + "/audio?segment=" + segment, "");
	}

	private HttpResponse<byte[]> audio(HttpResponse<String> session, String segment) throws Exception {
		return user.browser.getBytes(user.notebook + "/practice/" + id(session) + "/audio?segment=" + segment);
	}

	private HttpResponse<String> record(HttpResponse<String> session, String take, String segment, String reference,
			byte[] file) throws Exception {
		return user.browser.upload(user.notebook + "/practice/" + id(session) + "/recordings?segment=" + segment
				+ "&reference_id=" + reference, "audio/wav", file, Map.of("X-Take-Id", take));
	}

	private int count(String table, HttpResponse<String> session) {
		return jdbc.sql("select count(*) from " + table + " where session_id = ?")
			.param(-id(session))
			.query(Integer.class)
			.single();
	}

	private int practised(String mode) {
		return jdbc.sql("select count(*) from practice_records where notebook_id = ? and mode = ?")
			.param(Long.valueOf(user.notebook.substring(user.notebook.lastIndexOf('/') + 1)))
			.param(mode)
			.query(Integer.class)
			.single();
	}

	private static long id(HttpResponse<String> session) {
		return ((Number) read(session, "$.id")).longValue();
	}

	private <T> T json(HttpResponse<String> response, String path) {
		return read(response, path);
	}

}
