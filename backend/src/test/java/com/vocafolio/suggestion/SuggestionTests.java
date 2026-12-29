package com.vocafolio.suggestion;

import static com.vocafolio.ApiAssertions.assertError;
import static com.vocafolio.ApiAssertions.read;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import com.vocafolio.BrowserClient;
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

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "vocafolio.notebooks.cleanup-cron=-")
@Import({ TestcontainersConfiguration.class, FakeAi.class })
class SuggestionTests {

	static final String SENSES = """
			{"senses": [
			  {"part_of_speech": "noun", "meanings": {"tr": "portakal", "en": "orange (fruit)", "fr": "orange"}},
			  {"part_of_speech": "adjective", "meanings": {"tr": "turuncu", "en": ""}},
			  {"part_of_speech": "noun", "meanings": {"en": "only English"}}]}""";

	static final String DETAILS = """
			{"part_of_speech": "noun", "phonetic": "/ˈɒrɪndʒ/", "phonetic_native": "O-riç",
			 "pronunciation_note_native": "Taslak", "level": "A1", "definition_target": "A round fruit.",
			 "example_sentence": "I eat an orange.", "example_translation": "Bir portakal yerim.",
			 "synonyms": "", "antonyms": "", "word_family": "orangery: limonluk, orangeade: portakal suyu"}""";

	@LocalServerPort
	int port;

	@Autowired
	FakeAi ai;

	@Autowired
	JdbcClient jdbc;

	final AtomicInteger reviews = new AtomicInteger();

	@BeforeEach
	void prepareAnswers() {
		ai.reset();
		reviews.set(0);
		ai.answer("suggest_senses", request -> SENSES);
		ai.answer("suggest_details", request -> DETAILS);
		// The first correction still writes /dʒ/ as ç; the second one is right.
		ai.answer("review_pronunciation", request -> reviews.incrementAndGet() == 1
				? pronunciation("O-rinç", true) : pronunciation("O-rinc", true));
		ai.answer("suggest_topic", request -> "{\"description\": \"Geçmişte biten olaylar için.\", \"level\": \"A2\"}");
	}

	@Test
	void sensesKeepTheNotebooksLanguagesAndComeFromTheCacheTheNextTime() throws Exception {
		var user = EntryClient.withNewNotebook(port);

		var first = user.post("/words/suggest", "{\"term\": \"arancia\"}");
		assertThat(first.statusCode()).as(first.body()).isEqualTo(200);
		assertThat(read(first, "$.senses[*].part_of_speech").toString()).isEqualTo("[\"noun\",\"adjective\"]");
		assertThat(read(first, "$.senses[0].meanings").toString()).isEqualTo("{tr=portakal, en=orange (fruit)}");
		assertThat(read(first, "$.senses[1].meanings").toString()).isEqualTo("{tr=turuncu}");
		assertThat(read(first, "$.senses.length()").toString()).isEqualTo("2");
		assertThat(read(first, "$.source").toString()).isEqualTo("ai");
		assertThat(ai.lastInput("suggest_senses")).contains("\"term\":\"arancia\"", "\"Italian\"", "\"Turkish\"",
				"\"English\"");

		var again = user.post("/words/suggest", "{\"term\": \"  Arancia \"}");
		assertThat(read(again, "$.source").toString()).isEqualTo("cache");
		assertThat((Object) read(again, "$.senses")).as("the same senses, in any key order").isEqualTo(read(first, "$.senses"));
		assertThat(ai.operations()).containsExactly("suggest_senses");
		assertThat(usedCalls()).as("an answer from the cache costs no quota").isEqualTo(1);
	}

	@Test
	void aMisspelledWordComesWithItsCorrectionAndTheSensesOfTheRightWord() throws Exception {
		var user = englishNotebook();
		ai.answer("suggest_senses", request -> """
				{"corrected_term": " villain ", "senses": [
				  {"part_of_speech": "noun", "meanings": {"tr": "kötü karakter"}}]}""");

		var suggested = user.post("/words/suggest", "{\"term\": \"vilain\"}");
		assertThat(read(suggested, "$.corrected_term").toString()).isEqualTo("villain");
		assertThat(read(suggested, "$.senses[0].meanings.tr").toString()).isEqualTo("kötü karakter");

		var again = user.post("/words/suggest", "{\"term\": \"vilain\"}");
		assertThat(read(again, "$.source").toString()).isEqualTo("cache");
		assertThat(read(again, "$.corrected_term").toString()).isEqualTo("villain");
		assertThat(ai.operations()).as("the spelling is checked in the same call").containsExactly("suggest_senses");

		ai.answer("suggest_topic", request -> """
				{"corrected_title": "future perfect continuous", "description": "Gelecekte süren bir eylem için.",
				 "level": "B2"}""");
		var topic = user.post("/topics/suggest", "{\"title\": \"future perfect continous\"}");
		assertThat(read(topic, "$.corrected_title").toString()).isEqualTo("future perfect continuous");
	}

	@Test
	void theCacheBelongsToOneUserAndOneModel() throws Exception {
		var first = EntryClient.withNewNotebook(port);
		first.post("/words/suggest", "{\"term\": \"arancia\"}");

		var second = EntryClient.withNewNotebook(port);
		assertThat(read(second.post("/words/suggest", "{\"term\": \"arancia\"}"), "$.source").toString()).isEqualTo("ai");

		List<String> models = read(first.browser.get("/api/ai/models"), "$.models");
		first.browser.put("/api/ai/models/selected", "{\"model\": \"" + models.get(1) + "\"}");
		var otherModel = first.post("/words/suggest", "{\"term\": \"arancia\"}");
		assertThat(read(otherModel, "$.source").toString()).isEqualTo("ai");
		assertThat(read(otherModel, "$.model").toString()).isEqualTo(models.get(1));
		assertThat(ai.operations()).hasSize(3);
	}

	@Test
	void detailsAreCheckedByASecondReadingOfThePronunciation() throws Exception {
		var user = englishNotebook();

		var details = user.post("/words/suggest/details",
				"{\"term\": \"orange\", \"part_of_speech\": \"noun\", \"meaning\": \"portakal\"}");
		assertThat(details.statusCode()).as(details.body()).isEqualTo(200);
		assertThat(read(details, "$.phonetic_native").toString()).isEqualTo("O-rinc");
		assertThat(read(details, "$.pronunciation_note_native").toString()).isEqualTo("Son ses cam'daki c gibidir.");
		assertThat(read(details, "$.level").toString()).isEqualTo("A1");
		assertThat(read(details, "$.word_family").toString())
			.isEqualTo("orangery: limonluk\norangeade: portakal suyu");
		assertThat((Object) read(details, "$.synonyms")).isNull();
		assertThat(read(details, "$.source").toString()).isEqualTo("ai");
		assertThat(ai.operations()).containsExactly("suggest_details", "review_pronunciation",
				"review_pronunciation");
		assertThat(ai.lastInput("review_pronunciation")).contains("needs c, not ç or j");
		assertThat(ai.models()).as("every step uses the same model").containsOnly(ai.models().getFirst());

		var again = user.post("/words/suggest/details",
				"{\"term\": \"Orange\", \"part_of_speech\": \"noun\", \"meaning\": \"Portakal\"}");
		assertThat(read(again, "$.source").toString()).isEqualTo("cache");
		assertThat(read(again, "$.phonetic_native").toString()).isEqualTo("O-rinc");
		assertThat(ai.operations()).hasSize(3);
	}

	@Test
	void anIncompleteOrUncertainAnswerIsNotUsedAndNotKept() throws Exception {
		var user = englishNotebook();
		String request = "{\"term\": \"orange\", \"meaning\": \"portakal\"}";

		ai.answer("suggest_details", answer -> DETAILS.replace("\"A round fruit.\"", "\"\""));
		assertError(user.post("/words/suggest/details", request), 503, "invalid_response");
		assertThat(ai.operations()).containsExactly("suggest_details");

		ai.answer("suggest_details", answer -> DETAILS);
		ai.answer("review_pronunciation", answer -> pronunciation("O-rinc", false));
		assertError(user.post("/words/suggest/details", request), 503, "invalid_response");
		assertThat(ai.operations()).endsWith("suggest_details", "review_pronunciation");

		ai.answer("review_pronunciation", answer -> pronunciation("O-riç", true));
		assertError(user.post("/words/suggest/details", request), 503, "invalid_response");
		assertThat(ai.operations()).as("one repair, then it gives up").hasSize(6);

		ai.answer("suggest_senses", answer -> "{\"senses\": [{\"part_of_speech\": \"noun\", \"meanings\": {\"en\": \"x\"}}]}");
		assertError(user.post("/words/suggest", "{\"term\": \"orange\"}"), 503, "invalid_response");
		assertThat(jdbc.sql("select count(*) from suggestion_cache where user_id = (select max(id) from users)")
			.query(Integer.class)
			.single()).isZero();
	}

	@Test
	void providerFailuresKeepTheirCode() throws Exception {
		var user = EntryClient.withNewNotebook(port);
		ai.answer("suggest_senses", answer -> {
			throw FakeAi.quotaExceeded();
		});
		assertError(user.post("/words/suggest", "{\"term\": \"arancia\"}"), 503, "quota_exceeded");
	}

	@Test
	void topicsGetADescriptionAndALevel() throws Exception {
		var user = EntryClient.withNewNotebook(port);
		var suggested = user.post("/topics/suggest",
				"{\"title\": \"Passato prossimo\", \"description\": \"\", \"level\": null}");
		assertThat(suggested.statusCode()).as(suggested.body()).isEqualTo(200);
		assertThat(read(suggested, "$.description").toString()).isEqualTo("Geçmişte biten olaylar için.");
		assertThat(read(suggested, "$.level").toString()).isEqualTo("A2");
		assertThat(ai.lastInput("suggest_topic")).contains("\"title\":\"Passato prossimo\"", "\"Italian\"");
		assertThat(read(user.get("/topics/counts"), "$.total").toString())
			.as("a suggestion saves nothing").isEqualTo("0");

		ai.answer("suggest_topic", answer -> "{\"description\": \"Geçmişte biten olaylar için.\", \"level\": \"X9\"}");
		assertError(user.post("/topics/suggest", "{\"title\": \"Passato prossimo\"}"), 503, "invalid_response");
		assertError(user.post("/topics/suggest", "{\"title\": \"x\", \"level\": \"D1\"}"), 422, "validation_error");
	}

	@Test
	void onlyTheOwnerOfTheNotebookGetsSuggestions() throws Exception {
		var owner = EntryClient.withNewNotebook(port);
		var stranger = BrowserClient.withNewUser(port);
		for (String path : new String[] { "/words/suggest", "/words/suggest/details", "/topics/suggest" }) {
			assertError(stranger.post(owner.notebook + path,
					"{\"term\": \"arancia\", \"meaning\": \"portakal\", \"title\": \"x\"}"), 404, "notebook_not_found");
		}
		assertError(owner.post("/words/suggest", "{\"term\": \" \"}"), 422, "validation_error");
		assertThat(ai.operations()).isEmpty();
	}

	private EntryClient englishNotebook() throws Exception {
		var browser = BrowserClient.withNewUser(port);
		var created = browser.post("/api/notebooks",
				"{\"target_language\": \"en\", \"native_language\": \"tr\", \"helper_languages\": []}");
		assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
		return EntryClient.forNotebook(browser, read(created, "$.id"));
	}

	private int usedCalls() {
		return jdbc.sql("select coalesce(sum(calls), 0) from ai_usage where user_id = (select max(id) from users)")
			.query(Integer.class)
			.single();
	}

	private static String pronunciation(String reading, boolean reliable) {
		return """
				{"phonetic": "/ˈɒrɪndʒ/", "phonetic_native": "%s", "pronunciation_note_native": "Son ses cam'daki c gibidir.",
				 "reliable": %s}""".formatted(reading, reliable);
	}

}
