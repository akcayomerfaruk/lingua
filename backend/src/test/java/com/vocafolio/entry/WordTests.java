package com.vocafolio.entry;

import static com.vocafolio.ApiAssertions.assertError;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.URLEncoder;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;

import com.vocafolio.ApiAssertions;
import com.vocafolio.TestcontainersConfiguration;

import jakarta.persistence.EntityManagerFactory;

import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
class WordTests {

	@LocalServerPort
	int port;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	EntityManagerFactory entityManagerFactory;

	EntryClient user;

	@BeforeEach
	void signUp() throws Exception {
		user = EntryClient.withNewNotebook(port);
	}

	@Test
	void createdWordIsReadBackInFull() throws Exception {
		int label = user.label("word", "Hayvan");
		var created = user.post("/words", """
				{"term": " gatto ", "lexical_kind": "word", "phonetic": "ˈɡatto", "phonetic_native": "gatto",
				 "pronunciation_note_native": "çift t", "part_of_speech": "noun", "level": "A1",
				 "definition_target": "animale domestico", "example_sentence": "Il gatto dorme.",
				 "example_translation": "Kedi uyuyor.", "synonyms": "micio", "antonyms": "  ", "word_family": "gattino",
				 "meanings": {"tr": " kedi ", "en": ""}, "label_ids": [%d]}""".formatted(label));

		assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
		assertThat(this.<Map<String, Object>>json(created, "$")).containsEntry("term", "gatto")
			.containsEntry("part_of_speech", "noun")
			.containsEntry("level", "A1")
			.containsEntry("antonyms", null)
			.containsEntry("meanings", Map.of("tr", "kedi"))
			.containsEntry("learning_status", "new")
			.containsEntry("review_stage", 0)
			.containsEntry("next_review_date", null);
		assertThat(this.<List<Integer>>json(created, "$.labels[*].id")).containsExactly(label);
		assertThat(user.get("/words/" + json(created, "$.id")).body()).isEqualTo(created.body());
	}

	@Test
	void nativeMeaningIsRequired() throws Exception {
		for (String meanings : List.of("{}", "{\"tr\": \" \"}", "{\"en\": \"cat\"}")) {
			assertError(user.post("/words", withMeanings(meanings)), 422, "missing_meaning");
		}
		assertError(user.post("/words", withMeanings("{\"tr\": \"kedi\", \"fr\": \"chat\"}")), 422,
				"invalid_selection");
		assertThat(user.terms("")).isEmpty();
	}

	@Test
	void sameTermCanBeAddedTwice() throws Exception {
		user.word("piano", "yavaş");
		user.word("piano", "piyano");

		assertThat(user.terms("")).containsExactly("piano", "piano");
	}

	@Test
	void updateReplacesTheWholeWord() throws Exception {
		int label = user.label("word", "Hayvan");
		int id = user.word("gatto", "kedi", "\"level\": \"A1\", \"synonyms\": \"micio\"", label);
		int other = user.label("word", "Ev");

		var updated = user.put("/words/" + id, """
				{"term": "gatta", "lexical_kind": "word", "meanings": {"tr": "dişi kedi", "en": "cat"},
				 "label_ids": [%d], "version": 0}""".formatted(other));

		assertThat(updated.statusCode()).as(updated.body()).isEqualTo(200);
		assertThat(this.<Map<String, Object>>json(updated, "$")).containsEntry("term", "gatta")
			.containsEntry("level", null)
			.containsEntry("synonyms", null)
			.containsEntry("version", 1)
			.containsEntry("meanings", Map.of("tr", "dişi kedi", "en", "cat"));
		assertThat(this.<List<Integer>>json(updated, "$.labels[*].id")).containsExactly(other);
		assertThat(user.get("/words/" + id).body()).isEqualTo(updated.body());
	}

	@Test
	void outdatedFormCannotOverwriteANewerEdit() throws Exception {
		int id = user.word("gatto", "kedi");
		assertThat(update(id, "gatto nero", 0).statusCode()).isEqualTo(200);

		assertError(update(id, "gatto bianco", 0), 409, "entry_changed");
		assertError(user.put("/words/" + id, EntryClient.wordJson("x", "y", "")), 422, "validation_error");
		assertThat(this.<String>json(user.get("/words/" + id), "$.term")).isEqualTo("gatto nero");
	}

	@Test
	void onlyOneOfSimultaneousEditsWins() throws Exception {
		int id = user.word("gatto", "kedi");

		List<Integer> statuses = simultaneously(4, i -> update(id, "gatto " + i, 0).statusCode());

		assertThat(statuses).containsExactlyInAnyOrder(200, 409, 409, 409);
	}

	@Test
	void labelsCanBeAttachedTogetherAndRepeatedly() throws Exception {
		int id = user.word("gatto", "kedi");
		List<Integer> labels = new ArrayList<>();
		for (int i = 0; i < 4; i++) {
			labels.add(user.label("word", "etiket " + i));
		}

		List<Integer> statuses = simultaneously(4,
				i -> user.put("/words/" + id + "/labels/" + labels.get(i), "").statusCode());
		assertThat(statuses).containsOnly(200);
		user.put("/words/" + id + "/labels/" + labels.get(0), "");

		var detached = user.delete("/words/" + id + "/labels/" + labels.get(3));
		assertThat(this.<List<Integer>>json(detached, "$.labels[*].id")).containsExactlyElementsOf(labels.subList(0, 3));
		assertError(update(id, "gatto", 0), 409, "entry_changed");
	}

	@Test
	void labelsMustBelongToTheNotebookAndToWords() throws Exception {
		int id = user.word("gatto", "kedi");
		int topicLabel = user.label("topic", "Gramer");
		int foreignLabel = EntryClient.withNewNotebook(user.browser, "es").label("word", "Hayvan");

		for (int label : List.of(topicLabel, foreignLabel)) {
			assertError(user.put("/words/" + id + "/labels/" + label, ""), 404, "label_not_found");
			assertError(user.post("/words", EntryClient.wordJson("cane", "köpek", "", label)), 422,
					"invalid_selection");
		}
	}

	@Test
	void masteryCannotBeSetByHand() throws Exception {
		int id = user.word("gatto", "kedi");

		assertError(setStatus(id, "reviewing"), 409, "complete_learning_first");
		assertError(setStatus(id, "learned"), 409, "complete_learning_first");
		assertThat(this.<String>json(setStatus(id, "learning"), "$.learning_status")).isEqualTo("learning");
	}

	@Test
	void startingOverKeepsTheFirstLearningTime() throws Exception {
		int id = user.word("gatto", "kedi");
		jdbc.update("""
				update words set learning_status = 'REVIEWING', review_stage = 2, next_review_date = '2026-01-10',
				learned_at = '2026-01-01T08:00:00Z' where id = ?""", id);

		var restarted = setStatus(id, "new");

		assertThat(this.<Map<String, Object>>json(restarted, "$")).containsEntry("learning_status", "new")
			.containsEntry("review_stage", 0)
			.containsEntry("next_review_date", null)
			.containsEntry("learned_at", "2026-01-01T08:00:00Z");
	}

	@ParameterizedTest
	@CsvSource({ "istanbul, İstanbul", "ISTANBUL, İstanbul", "ışık, IŞIK", "işik, IŞIK", "PERCHÉ, perché",
			"kedi, gatto", "50%, sconto 50%", "a_b, a_b" })
	void searchIgnoresCaseAndTurkishDots(String search, String expected) throws Exception {
		user.word("İstanbul", "şehir");
		user.word("IŞIK", "aydınlık");
		user.word("perché", "neden");
		user.word("gatto", "KEDİ");
		user.word("sconto 50%", "indirim");
		user.word("a_b", "harf");
		user.word("acb", "harfler");

		assertThat(user.terms("search=" + encode(search))).containsExactly(expected);
	}

	@Test
	void choicesWithinAFilterAreOrAndFiltersAreAnd() throws Exception {
		int food = user.label("word", "Yemek");
		int home = user.label("word", "Ev");
		user.word("pane", "ekmek", "\"level\": \"A1\", \"part_of_speech\": \"noun\"", food, home);
		user.word("mangiare", "yemek", "\"level\": \"A2\", \"part_of_speech\": \"verb\"", food);
		user.word("casa", "ev", "\"level\": \"A1\", \"part_of_speech\": \"noun\"", home);
		user.word("bello", "güzel", "\"level\": \"B1\", \"part_of_speech\": \"adjective\"");

		assertThat(user.terms("level=A1&level=A2")).containsExactly("pane", "mangiare", "casa");
		assertThat(user.terms("level=A1&level=A2&label_id=" + food)).containsExactly("pane", "mangiare");
		assertThat(user.terms("label_id=" + food + "&label_id=" + home)).containsExactly("pane", "mangiare", "casa");
		assertThat(user.terms("part_of_speech=verb&status=new")).containsExactly("mangiare");
		assertThat(user.terms("status=learning")).isEmpty();
	}

	@Test
	void everyOrderIsStable() throws Exception {
		user.word("zio", "amca", "\"level\": \"B1\"");
		user.word("è", "-dır", "\"level\": \"A1\"");
		user.word("Fame", "açlık");
		user.word("essere", "olmak", "\"level\": \"A1\"");

		assertThat(user.terms("sort=created_asc")).containsExactly("zio", "è", "Fame", "essere");
		assertThat(user.terms("sort=created_desc")).containsExactly("essere", "Fame", "è", "zio");
		assertThat(user.terms("sort=term_asc")).containsExactly("è", "essere", "Fame", "zio");
		assertThat(user.terms("sort=term_desc")).containsExactly("zio", "Fame", "essere", "è");
		assertThat(user.terms("sort=level_asc")).containsExactly("è", "essere", "zio", "Fame");
		assertThat(user.terms("sort=level_desc")).containsExactly("zio", "è", "essere", "Fame");
	}

	@Test
	void pagesBeyondTheEndShowTheLastPage() throws Exception {
		int label = user.label("word", "Sayı");
		for (String term : List.of("uno", "due", "tre")) {
			user.word(term, "sayı", "", label);
		}

		var last = user.get("/words?page=9&page_size=2");

		assertThat(this.<List<String>>json(last, "$.items[*].term")).containsExactly("tre");
		assertThat(this.<String>json(last, "$.items[0].primary_meaning")).isEqualTo("sayı");
		assertThat(this.<List<Integer>>json(last, "$.items[0].labels[*].id")).containsExactly(label);
		assertThat(this.<Map<String, Object>>json(last, "$")).containsEntry("page", 2)
			.containsEntry("page_size", 2)
			.containsEntry("total", 3)
			.containsEntry("total_pages", 2);
		assertThat(this.<Integer>json(user.get("/words?search=yok"), "$.total_pages")).isEqualTo(1);
	}

	@ParameterizedTest
	@ValueSource(strings = { "page=0", "page_size=101", "page=x", "sort=term", "level=Z9", "label_id=x" })
	void invalidListParametersAreRefused(String query) throws Exception {
		var response = user.get("/words?" + query);

		assertError(response, 422, "validation_error");
		assertThat(response.body()).doesNotContain("java", "vocafolio");
	}

	@Test
	void countsCoverEveryStatus() throws Exception {
		user.word("uno", "bir");
		setStatus(user.word("due", "iki"), "learning");

		assertThat(this.<Map<String, Object>>json(user.get("/words/counts"), "$"))
			.isEqualTo(Map.of("total", 2, "new", 1, "learning", 1, "reviewing", 0, "learned", 0));
	}

	@Test
	void exportTakesTheSameNumberOfQueriesForMoreWords() throws Exception {
		int label = user.label("word", "Sayı");
		Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
		statistics.setStatisticsEnabled(true);
		try {
			user.word("parola 0", "kelime", "", label);
			long forOne = exportQueries(statistics, 1);
			for (int i = 1; i < 20; i++) {
				user.word("parola " + i, "kelime", "", label);
			}
			assertThat(exportQueries(statistics, 20)).isEqualTo(forOne);
		}
		finally {
			statistics.setStatisticsEnabled(false);
		}
	}

	@Test
	void wordsOfAnotherUserOrNotebookAreNotFound() throws Exception {
		int id = user.word("gatto", "kedi");
		var stranger = EntryClient.withNewNotebook(port);
		var otherNotebook = EntryClient.withNewNotebook(user.browser, "es");

		for (String path : List.of("/words", "/words/counts", "/words/export", "/words/" + id)) {
			assertError(stranger.browser.get(user.notebook + path), 404, "notebook_not_found");
		}
		for (EntryClient other : List.of(stranger, otherNotebook)) {
			assertThat(other.terms("")).isEmpty();
			assertError(other.get("/words/" + id), 404, "word_not_found");
			assertError(other.put("/words/" + id, EntryClient.wordJson("x", "y", "\"version\": 0")), 404,
					"word_not_found");
			assertError(other.put("/words/" + id + "/status", "{\"status\": \"learning\"}"), 404, "word_not_found");
			assertError(other.delete("/words/" + id), 404, "word_not_found");
		}
		assertThat(user.terms("")).containsExactly("gatto");
	}

	@Test
	void wordsDisappearWithTheirNotebook() throws Exception {
		int id = user.word("gatto", "kedi", "", user.label("word", "Hayvan"));

		user.post("/deletion", "");
		assertError(user.get("/words/" + id), 404, "notebook_not_found");
		jdbc.update("delete from notebooks where id = (select notebook_id from words where id = ?)", id);

		assertThat(jdbc.queryForObject("select count(*) from words where id = ?", Integer.class, id)).isZero();
	}

	@Test
	void deletedWordIsGone() throws Exception {
		int id = user.word("gatto", "kedi", "", user.label("word", "Hayvan"));

		assertThat(user.delete("/words/" + id).statusCode()).isEqualTo(204);

		assertError(user.delete("/words/" + id), 404, "word_not_found");
		assertThat(user.terms("")).isEmpty();
	}

	private long exportQueries(Statistics statistics, int expectedWords) throws Exception {
		statistics.clear();
		assertThat(this.<List<Object>>json(user.get("/words/export"), "$")).hasSize(expectedWords);
		return statistics.getPrepareStatementCount();
	}

	private HttpResponse<String> update(int id, String term, int version) throws Exception {
		return user.put("/words/" + id, EntryClient.wordJson(term, "kedi", "\"version\": " + version));
	}

	private HttpResponse<String> setStatus(int id, String status) throws Exception {
		return user.put("/words/" + id + "/status", "{\"status\": \"" + status + "\"}");
	}

	private static String withMeanings(String meanings) {
		return "{\"term\": \"gatto\", \"lexical_kind\": \"word\", \"label_ids\": [], \"meanings\": " + meanings + "}";
	}

	private static String encode(String value) {
		return URLEncoder.encode(value, StandardCharsets.UTF_8);
	}

	private <T> T json(HttpResponse<String> response, String path) {
		return ApiAssertions.read(response, path);
	}

	private interface Attempt {

		int run(int index) throws Exception;

	}

	private static List<Integer> simultaneously(int attempts, Attempt attempt) throws Exception {
		var barrier = new CyclicBarrier(attempts);
		List<Callable<Integer>> tasks = new ArrayList<>();
		for (int i = 0; i < attempts; i++) {
			int index = i;
			tasks.add(() -> {
				barrier.await();
				return attempt.run(index);
			});
		}
		List<Integer> results = new ArrayList<>();
		try (var executor = Executors.newFixedThreadPool(attempts)) {
			for (var result : executor.invokeAll(tasks)) {
				results.add(result.get());
			}
		}
		return results;
	}

}
