package com.vocafolio.lesson;

import static com.vocafolio.ApiAssertions.assertError;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import javax.sql.DataSource;

import com.vocafolio.ApiAssertions;
import com.vocafolio.MutableClock;
import com.vocafolio.MutableClockConfiguration;
import com.vocafolio.TestcontainersConfiguration;
import com.vocafolio.ai.FakeAi;
import com.vocafolio.entry.EntryClient;
import com.zaxxer.hikari.HikariDataSource;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "vocafolio.notebooks.cleanup-cron=-")
@Import({ TestcontainersConfiguration.class, MutableClockConfiguration.class, FakeAi.class })
class LessonTests {

	@LocalServerPort
	int port;

	@Autowired
	FakeAi ai;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	DataSource dataSource;

	@Autowired
	MutableClock clock;

	final FakeLessons lessons = new FakeLessons();

	EntryClient user;

	@BeforeEach
	void signUp() throws Exception {
		user = EntryClient.withNewNotebook(port);
		lessons.answerWith(ai);
	}

	@Test
	void firstOpeningWritesMaterialAndLaterOnesReuseIt() throws Exception {
		int word = user.word("gatto", "kedi", "\"level\": \"A1\", \"part_of_speech\": \"noun\", \"phonetic\": \"ˈɡatto\"");

		var opened = open(word, true);

		assertThat(this.<Map<String, Object>>json(opened, "$")).containsEntry("kind", "word")
			.containsEntry("entry_id", word)
			.containsEntry("term", "gatto")
			.containsEntry("meaning", "kedi")
			.containsEntry("phonetic", "ˈɡatto")
			.containsEntry("exercises_ready", true);
		assertThat(this.<List<Object>>json(opened, "$.examples")).hasSize(6);
		assertThat(this.<String>json(opened, "$.teaching.patterns[0].form")).isEqualTo("il gatto");
		// The answers must not reach the browser.
		assertThat(opened.body()).doesNotContain("Arrange", "Write", "accepted");
		assertThat(ai.operations()).containsExactly("write_lesson", "review_lesson");
		assertThat(ai.lastInput("write_lesson")).contains("\"saved_meaning\":\"kedi\"", "\"Italian\"", "\"Turkish\"");
		assertThat(this.<String>json(user.get("/words/" + word), "$.learning_status")).isEqualTo("learning");

		var reopened = open(word, false);
		assertThat(reopened.body()).isEqualTo(opened.body());
		assertThat(user.get("/lessons/" + id(opened)).body()).isEqualTo(opened.body());
		assertThat(ai.operations()).hasSize(2);
	}

	@Test
	void newAttemptOpensAtOnceAndGetsNewExercisesAfterwards() throws Exception {
		int word = user.word("gatto", "kedi");
		var first = open(word, true);
		String usedSentence = jdbc.sql("select exercises #>> '{write,4,sentence}' from lessons where id = ?")
			.param(id(first))
			.query(String.class)
			.single();

		startExercises(first);
		assertThat(attempt(open(word, true))).as("unused questions are kept").isEqualTo(attempt(first));
		giveUpFirstQuestion(first);

		var second = open(word, true);
		assertThat(this.<Boolean>json(second, "$.exercises_ready")).isFalse();
		assertThat(attempt(second)).isNotEqualTo(attempt(first));
		assertThat(this.<Object>json(second, "$.examples")).isEqualTo(json(first, "$.examples"));
		assertThat(ai.operations()).hasSize(2);

		assertError(prepare(second, attempt(first)), 409, "stale_session");
		var ready = prepare(second, attempt(second));
		assertThat(this.<Boolean>json(ready, "$.exercises_ready")).isTrue();
		assertThat(ai.operations()).hasSize(4).endsWith("write_exercises", "review_lesson");
		assertThat(ai.lastInput("write_exercises")).contains(usedSentence, "Example");

		assertThat(prepare(second, attempt(second)).body()).isEqualTo(ready.body());
		assertThat(ai.operations()).hasSize(4);
	}

	@Test
	void failedPreparationCanBeRepeated() throws Exception {
		int word = user.word("gatto", "kedi");
		giveUpFirstQuestion(open(word, true));
		var second = open(word, true);
		ai.answer("write_exercises", request -> "{");
		assertError(prepare(second, attempt(second)), 503, "invalid_response");

		ai.answer("write_exercises", request -> "{" + lessons.exercises() + "}");
		assertThat(prepare(second, attempt(second)).statusCode()).isEqualTo(200);
	}

	@Test
	void editorsCorrectionsAreSaved() throws Exception {
		ai.answer("review_lesson", request -> {
			List<String> texts = new ArrayList<>(FakeLessons.texts(request));
			texts.set(0, "Düzeltilmiş anlatım");
			return FakeLessons.approval(texts);
		});

		assertThat(this.<String>json(open(user.word("gatto", "kedi"), true), "$.teaching.overview"))
			.isEqualTo("Düzeltilmiş anlatım");
	}

	@Test
	void rejectedMaterialIsRepairedOnce() throws Exception {
		var rounds = new AtomicInteger();
		ai.answer("write_lesson", request -> lessons.lesson(rounds.incrementAndGet() == 1 ? 5 : 6));

		assertThat(open(user.word("gatto", "kedi"), true).statusCode()).isEqualTo(200);

		assertThat(ai.operations()).containsExactly("write_lesson", "write_lesson", "review_lesson");
		assertThat(ai.lastInput("write_lesson")).contains("examples must have exactly 6 items.", "previous_answer");
	}

	@Test
	void sentencesOfTheWrongLengthAreAskedForOnceMoreButNeverKeepALessonShut() throws Exception {
		int advanced = user.word("felino", "kedigil", "\"level\": \"C1\"");

		assertThat(user.post("/lessons", "{\"word_id\": " + advanced + "}").statusCode()).isEqualTo(200);

		assertThat(ai.operations()).containsExactly("write_lesson", "write_lesson", "review_lesson");
		assertThat(ai.lastInput("write_lesson")).contains("has 3 words, not 9 to 16.", "\"exercise_words\":[9,11,13,14,16]");
	}

	@Test
	void materialTheEditorNeverApprovesIsNotSaved() throws Exception {
		int word = user.word("gatto", "kedi");
		List<String> answers = List.of("{\"valid\": false, \"issues\": [\"Wrong meaning\"], \"native_texts\": []}",
				"{\"valid\": true, \"issues\": [\"Wrong meaning\"], \"native_texts\": []}",
				"{\"valid\": true, \"issues\": [], \"native_texts\": [\"one\"]}", "{}", "broken");
		for (String answer : answers) {
			ai.reset();
			ai.answer("write_lesson", request -> lessons.lesson(6));
			ai.answer("review_lesson", request -> answer);
			assertError(open(word, true), 503, "invalid_response");
			assertThat(ai.operations()).hasSize(4);
		}

		assertThat(lessonsOf(word)).isZero();
		assertThat(this.<String>json(user.get("/words/" + word), "$.learning_status")).isEqualTo("new");
	}

	@Test
	void editedEntryRenewsTheMaterialButPronunciationDoesNot() throws Exception {
		int word = user.word("gatto", "kedi");
		var opened = open(word, true);

		edit(word, "kedi", "\"phonetic\": \"ˈɡatto\"");
		assertThat(this.<String>json(user.get("/lessons/" + id(opened)), "$.phonetic")).isEqualTo("ˈɡatto");

		edit(word, "erkek kedi", "\"phonetic\": \"ˈɡatto\"");
		assertError(user.get("/lessons/" + id(opened)), 409, "lesson_refresh_required");
		assertError(prepare(opened, attempt(opened)), 409, "lesson_refresh_required");

		var renewed = open(word, false);
		assertThat(id(renewed)).isEqualTo(id(opened));
		assertThat(attempt(renewed)).isNotEqualTo(attempt(opened));
		assertThat(this.<String>json(renewed, "$.meaning")).isEqualTo("erkek kedi");
		assertThat(ai.operations()).hasSize(4);
	}

	@Test
	void materialForAnEntryEditedMeanwhileIsDiscarded() throws Exception {
		int word = user.word("gatto", "kedi");
		ai.answer("write_lesson", request -> {
			try {
				edit(word, "erkek kedi", "");
			}
			catch (Exception ex) {
				throw new IllegalStateException(ex);
			}
			return lessons.lesson(6);
		});

		assertError(open(word, true), 409, "stale_session");
		assertThat(lessonsOf(word)).isZero();
	}

	@Test
	void noDatabaseConnectionIsHeldWhileTheAiWorks() throws Exception {
		var pool = dataSource.unwrap(HikariDataSource.class).getHikariPoolMXBean();
		List<Integer> active = new ArrayList<>();
		ai.answer("write_lesson", request -> {
			active.add(pool.getActiveConnections());
			return lessons.lesson(6);
		});
		ai.answer("review_lesson", request -> {
			active.add(pool.getActiveConnections());
			return FakeLessons.approval(FakeLessons.texts(request));
		});

		open(user.word("gatto", "kedi"), true);

		assertThat(active).containsExactly(0, 0);
	}

	@Test
	void simultaneousFirstOpeningsShareOneLesson() throws Exception {
		int word = user.word("gatto", "kedi");
		var writers = new CyclicBarrier(2);
		ai.answer("write_lesson", request -> {
			try {
				writers.await();
			}
			catch (Exception ex) {
				throw new IllegalStateException(ex);
			}
			return lessons.lesson(6);
		});

		Callable<HttpResponse<String>> opening = () -> open(word, true);
		try (var executor = Executors.newFixedThreadPool(2)) {
			var results = executor.invokeAll(Collections.nCopies(2, opening));
			assertThat(results.get(0).get().statusCode()).isEqualTo(200);
			assertThat(results.get(0).get().body()).isEqualTo(results.get(1).get().body());
		}
		assertThat(lessonsOf(word)).isEqualTo(1);
	}

	@Test
	void topicLessonTeachesItsDescription() throws Exception {
		var topic = user.post("/topics",
				"{\"title\": \"Articoli\", \"description\": \"Tanımlıklar\", \"level\": \"A1\", \"label_ids\": []}");
		int id = json(topic, "$.id");

		var opened = user.post("/lessons", "{\"topic_id\": " + id + "}");

		assertThat(this.<Map<String, Object>>json(opened, "$")).containsEntry("kind", "topic")
			.containsEntry("entry_id", id)
			.containsEntry("meaning", "Tanımlıklar")
			.containsEntry("part_of_speech", null);
		user.delete("/topics/" + id);
		assertError(user.get("/lessons/" + id(opened)), 404, "lesson_not_found");
	}

	@Test
	void dailyLimitStopsCallsUntilTheNextDay() throws Exception {
		int word = user.word("gatto", "kedi");
		long userId = this.<Integer>json(user.browser.get("/api/auth/me"), "$.id");
		jdbc.sql("insert into ai_usage (user_id, usage_day, calls) values (?, ?, 99)")
			.params(userId, LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC))
			.update();

		assertError(open(word, true), 429, "daily_ai_limit");
		assertThat(ai.operations()).containsExactly("write_lesson");

		clock.advance(Duration.ofDays(1));
		assertThat(open(word, true).statusCode()).isEqualTo(200);
	}

	@Test
	void everyOfferedModelCanOpenALesson() throws Exception {
		var offered = user.browser.get("/api/ai/models");
		List<String> models = json(offered, "$.models");
		assertThat(models).contains(this.<String>json(offered, "$.default_model")).doesNotHaveDuplicates();
		for (String model : models) {
			int word = user.word("gatto " + model, "kedi");
			assertThat(user.post("/lessons", "{\"word_id\": %d, \"model\": \"%s\"}".formatted(word, model)).statusCode())
				.isEqualTo(200);
		}
	}

	@Test
	void invalidRequestsAndOtherUsersLessonsAreRefused() throws Exception {
		int word = user.word("gatto", "kedi");
		for (String body : List.of("{}", "{\"word_id\": 1, \"topic_id\": 1}")) {
			assertError(user.post("/lessons", body), 422, "validation_error");
		}
		assertError(user.post("/lessons", "{\"word_id\": " + word + ", \"model\": \"../other\"}"), 422,
				"model_not_found");
		assertError(user.post("/lessons", "{\"word_id\": 999999999}"), 404, "word_not_found");
		assertThat(ai.operations()).isEmpty();
		var opened = open(word, true);

		var stranger = EntryClient.withNewNotebook(port);
		assertError(stranger.browser.get(user.notebook + "/lessons/" + id(opened)), 404, "notebook_not_found");
		assertError(stranger.get("/lessons/" + id(opened)), 404, "lesson_not_found");
		assertError(stranger.post("/lessons", "{\"word_id\": " + word + "}"), 404, "word_not_found");
		assertError(stranger.post("/lessons/" + id(opened) + "/exercises",
				"{\"attempt_id\": \"" + attempt(opened) + "\"}"), 404, "lesson_not_found");
	}

	private HttpResponse<String> open(int word, boolean newAttempt) throws Exception {
		return user.post("/lessons", "{\"word_id\": %d, \"new_attempt\": %s}".formatted(word, newAttempt));
	}

	private HttpResponse<String> prepare(HttpResponse<String> lesson, String attempt) throws Exception {
		return user.post("/lessons/" + id(lesson) + "/exercises", "{\"attempt_id\": \"" + attempt + "\"}");
	}

	private HttpResponse<String> startExercises(HttpResponse<String> lesson) throws Exception {
		return act(lesson, "next");
	}

	private void giveUpFirstQuestion(HttpResponse<String> lesson) throws Exception {
		act(startExercises(user.get("/lessons/" + id(lesson))), "reveal");
	}

	private HttpResponse<String> act(HttpResponse<String> lesson, String action) throws Exception {
		int version = json(lesson, "$.version");
		var response = user.post("/lessons/" + id(lesson) + "/actions",
				"{\"request_id\": \"%s\", \"version\": %d, \"action\": \"%s\"}".formatted(UUID.randomUUID(), version,
						action));
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		return response;
	}

	private void edit(int word, String meaning, String extra) throws Exception {
		int version = json(user.get("/words/" + word), "$.version");
		var response = user.put("/words/" + word, EntryClient.wordJson("gatto", meaning,
				"\"version\": " + version + (extra.isEmpty() ? "" : ", " + extra)));
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
	}

	private int lessonsOf(int word) {
		return jdbc.sql("select count(*) from lessons where word_id = ?").param(word).query(Integer.class).single();
	}

	private int id(HttpResponse<String> lesson) {
		return json(lesson, "$.id");
	}

	private String attempt(HttpResponse<String> lesson) {
		return json(lesson, "$.attempt_id");
	}

	private <T> T json(HttpResponse<String> response, String path) {
		return ApiAssertions.read(response, path);
	}

}
