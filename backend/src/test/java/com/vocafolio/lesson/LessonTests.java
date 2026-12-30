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
		assertThat(ai.operations()).containsExactly("write_lesson", "translate_back", "review_lesson");
		assertThat(ai.lastInput("write_lesson")).contains("\"saved_meaning\":\"kedi\"", "\"Italian\"", "\"Turkish\"");
		assertThat(this.<String>json(user.get("/words/" + word), "$.learning_status")).isEqualTo("learning");

		var reopened = open(word, false);
		assertThat(reopened.body()).isEqualTo(opened.body());
		assertThat(user.get("/lessons/" + id(opened)).body()).isEqualTo(opened.body());
		assertThat(ai.operations()).hasSize(3);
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
		assertThat(ai.operations()).hasSize(3);

		assertError(prepare(second, attempt(first)), 409, "stale_session");
		var ready = prepare(second, attempt(second));
		assertThat(this.<Boolean>json(ready, "$.exercises_ready")).isTrue();
		assertThat(ai.operations()).hasSize(6).endsWith("write_exercises", "translate_back", "review_lesson");
		assertThat(ai.lastInput("write_exercises")).contains(usedSentence, "Example");

		assertThat(prepare(second, attempt(second)).body()).isEqualTo(ready.body());
		assertThat(ai.operations()).hasSize(6);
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
	void anExplanationWithAMistakeIsWrittenAgain() throws Exception {
		var reviews = new AtomicInteger();
		ai.answer("review_lesson", request -> reviews.incrementAndGet() == 1
				? FakeLessons.review(request, Map.of(1, "true", 2, "spelled")) : FakeLessons.approval(request));
		ai.answer("rewrite_sentences", request -> """
				{"teaching": {"overview": "Düzeltilmiş anlatım", "patterns": [{"form": "il gatto", "explanation": "kedi"}],
				              "usage_note": "", "common_mistake": ""}}""");

		var opened = open(user.word("gatto", "kedi"), true);

		assertThat(this.<String>json(opened, "$.teaching.overview")).isEqualTo("Düzeltilmiş anlatım");
		assertThat(ai.lastInput("rewrite_sentences")).contains("This is not true: Kısa anlatım",
				"This has a spelling or grammar mistake: il gatto: kedi");
		assertThat(ai.operations()).as("the sentences were right, so nothing is translated back").containsExactly(
				"write_lesson", "translate_back", "review_lesson", "rewrite_sentences", "review_lesson");
	}

	@Test
	void otherOrdersTheEditorRefusesAreDropped() throws Exception {
		ai.answer("write_lesson", request -> lessons.lesson(6)
			.replaceAll("(Arrange gatto (\\d+)\\.\"[^}]*\"accepted\": \\[)", "$1\"Gatto arrange $2.\", \"$2 arrange gatto.\""));
		ai.answer("review_lesson", request -> FakeLessons.approval(request).replaceAll("(\"order_\\d+_2\":)0.9", "$10.2"));

		var opened = open(user.word("gatto", "kedi"), true);

		assertThat(jdbc.sql("select jsonb_array_length(exercises #> '{arrange,0,accepted}') from lessons where id = ?")
			.param(id(opened))
			.query(Integer.class)
			.single()).isEqualTo(1);
	}

	@Test
	void aSentenceThatOnlySoundsUnusualNeverKeepsALessonShut() throws Exception {
		ai.answer("rewrite_sentences", request -> "{\"write\": [" + lessons.write(1) + "]}");
		ai.answer("review_lesson", request -> {
			Map<String, String> questions = FakeLessons.read(request, "$.questions");
			return FakeLessons.review(request, Map.of(questions.containsKey("simple_enough_16") ? 16 : 1, "natural_sentence"));
		});

		assertThat(open(user.word("gatto", "kedi"), true).statusCode()).isEqualTo(200);
		assertThat(ai.operations()).filteredOn("rewrite_sentences"::equals).hasSize(4);
	}

	@Test
	void rejectedMaterialIsRepairedOnce() throws Exception {
		var rounds = new AtomicInteger();
		ai.answer("write_lesson", request -> lessons.lesson(rounds.incrementAndGet() == 1 ? 5 : 6));

		assertThat(open(user.word("gatto", "kedi"), true).statusCode()).isEqualTo(200);

		assertThat(ai.operations()).containsExactly("write_lesson", "write_lesson", "translate_back", "review_lesson");
		assertThat(ai.lastInput("write_lesson")).contains("examples must have exactly 6 items.");
	}

	@Test
	void sentencesOfTheWrongLengthAreAskedForOnceMoreButNeverKeepALessonShut() throws Exception {
		ai.answer("rewrite_sentences", request -> "{" + lessons.exercises() + "}");
		int advanced = user.word("felino", "kedigil", "\"level\": \"C1\"");

		assertThat(user.post("/lessons", "{\"word_id\": " + advanced + "}").statusCode()).isEqualTo(200);

		assertThat(ai.operations()).containsExactly("write_lesson", "rewrite_sentences", "rewrite_sentences",
				"translate_back", "review_lesson");
		assertThat(ai.lastInput("write_lesson")).contains("\"exercise_words\":[9,11,13,14,16]");
		assertThat(ai.lastInput("rewrite_sentences")).contains("It has 3 words, not 9 to 16.");
	}

	@Test
	void onlyTheSentencesTheEditorRefusesAreWrittenAgain() throws Exception {
		var reviews = new AtomicInteger();
		// The second and the thirteenth of 16 sentences: an example, and the second one to write.
		ai.answer("review_lesson", request -> reviews.incrementAndGet() == 1
				? FakeLessons.review(request, Map.of(2, "natural_sentence", 13, "translation_leads_to_it"))
				: FakeLessons.approval(request));
		ai.answer("rewrite_sentences", request -> """
				{"examples": [{"situation": "", "sentence": "Il gatto nuovo.", "translation": "Yeni kedi",
				               "collocation": "il gatto"}], "write": [%s]}""".formatted(lessons.write(1)));

		var opened = open(user.word("gatto", "kedi"), true);

		assertThat(this.<String>json(opened, "$.examples[1].sentence")).isEqualTo("Il gatto nuovo.");
		assertThat(ai.operations()).containsExactly("write_lesson", "translate_back", "review_lesson",
				"rewrite_sentences", "translate_back", "review_lesson");
		assertThat(ai.lastInput("rewrite_sentences")).contains("A native speaker would not say this sentence.",
				"The translation naturally leads to another sentence", "\"group\":\"write\"", "kept_sentences");
		assertThat(ai.lastInput("review_lesson")).as("what is right is not checked again").contains("Il gatto nuovo.")
			.doesNotContain("Explanation", "Item 3");
	}

	@Test
	void aTranslationThatLeadsToAnotherSentenceIsShownToTheEditor() throws Exception {
		open(user.word("gatto", "kedi"), true);
		assertThat(ai.lastInput("translate_back")).contains("Kedi 7").doesNotContain("gatto", "Arrange", "saved_meaning");
		assertThat(ai.lastInput("review_lesson")).contains("Back translation 1: gatto 1", "Studied word: gatto", "Level: A2");
		assertThat(ai.operations()).hasSize(3);

		var round = new AtomicInteger();
		ai.answer("translate_back", request -> round.incrementAndGet() > 1 ? FakeLessons.translatedBack(request, "gatti gatto")
				: FakeLessons.translatedBack(request, "gatto").replace("gatto 16", "felino 16"));
		ai.answer("rewrite_sentences", request -> "{\"write\": [%s]}".formatted(lessons.write(1)));
		assertThat(open(user.word("Gatto", "erkek kedi"), true).statusCode()).isEqualTo(200);
		assertThat(ai.lastInput("rewrite_sentences")).as("the editor saw nothing wrong with it").contains("felino 16");
	}

	@Test
	void aWordTheTranslationsHardlyEverLeadToIsLeftToTheEditor() throws Exception {
		ai.answer("translate_back", request -> FakeLessons.translatedBack(request, "felino"));
		assertThat(open(user.word("gatto", "kedi"), true).statusCode()).isEqualTo(200);
		assertThat(ai.operations()).containsExactly("write_lesson", "translate_back", "review_lesson");
	}

	@Test
	void anExerciseWhosePartsNeverFitOpensWithoutAHint() throws Exception {
		ai.answer("write_lesson", request -> lessons.lesson(6).replace("\"native_words\": \"-edi\"", "\"native_words\": \"köpek\""));
		ai.answer("rewrite_sentences", request -> "{\"write\": [%s]}".formatted(lessons.write(5).replace("\"-edi\"", "\"köpek\"")));

		var opened = open(user.word("gatto", "kedi"), true);

		assertThat(opened.statusCode()).isEqualTo(200);
		assertThat(ai.lastInput("rewrite_sentences")).contains("köpek", "does not stand in the translation");
		assertThat(jdbc.sql("select exercises #>> '{write,0,parts}' from lessons where id = ?")
			.param(id(opened))
			.query(String.class)
			.single()).isEqualTo("[]");
	}

	@Test
	void aRepairThatIsOnlyAPityMayFail() throws Exception {
		ai.answer("write_lesson", request -> lessons.lesson(6).replace("\"-edi\"", "\"köpek\""));
		ai.answer("rewrite_sentences", request -> {
			throw FakeAi.unavailable();
		});
		assertThat(open(user.word("gatto", "kedi"), true).statusCode()).isEqualTo(200);
		assertThat(ai.operations()).containsExactly("write_lesson", "rewrite_sentences", "translate_back", "review_lesson");

		ai.answer("review_lesson", request -> FakeLessons.review(request, Map.of(3, "same_meaning")));
		assertError(open(user.word("micio", "kedi"), true), 503, "provider_unavailable");
	}

	@Test
	void sentencesFromBeforeThePartsAreWrittenAgainWithTheNextAttempt() throws Exception {
		int word = user.word("gatto", "kedi");
		var opened = open(word, true);
		assertThat(this.<Boolean>json(open(word, true), "$.exercises_ready")).isTrue();
		jdbc.sql("""
				update lessons set exercises = jsonb_set(exercises, '{write}',
				  (select jsonb_agg(exercise - 'parts') from jsonb_array_elements(exercises -> 'write') exercise))
				where id = ?""").param(id(opened)).update();

		assertThat(this.<Boolean>json(open(word, true), "$.exercises_ready")).isFalse();
	}

	@Test
	void materialTheEditorNeverApprovesIsNotSaved() throws Exception {
		int word = user.word("gatto", "kedi");
		ai.answer("rewrite_sentences", request -> "{\"write\": [" + lessons.write(1) + "]}");
		ai.answer("review_lesson", request -> {
			Map<String, String> questions = FakeLessons.read(request, "$.questions");
			return FakeLessons.review(request, Map.of(questions.containsKey("same_meaning_16") ? 16 : 1, "same_meaning"));
		});
		assertError(open(word, true), 503, "invalid_response");
		assertThat(ai.operations()).filteredOn("rewrite_sentences"::equals).hasSize(4);

		for (String answer : List.of("{\"same_meaning_1\": 0.9}", "{}", "broken")) {
			lessons.answerWith(ai);
			ai.answer("review_lesson", request -> answer);
			assertError(open(word, true), 503, "invalid_response");
			assertThat(ai.operations()).containsExactly("write_lesson", "translate_back", "review_lesson");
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
		assertThat(ai.operations()).hasSize(6);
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
			return FakeLessons.approval(request);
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
		jdbc.sql("insert into ai_usage (user_id, usage_day, calls) values (?, ?, 299)")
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
