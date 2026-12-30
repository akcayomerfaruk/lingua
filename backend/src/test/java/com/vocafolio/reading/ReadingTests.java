package com.vocafolio.reading;

import static com.vocafolio.ApiAssertions.assertError;
import static com.vocafolio.ApiAssertions.read;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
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

import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "vocafolio.notebooks.cleanup-cron=-")
@Import({ TestcontainersConfiguration.class, FakeAi.class })
class ReadingTests {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	@LocalServerPort
	int port;

	@Autowired
	FakeAi ai;

	@Autowired
	JdbcClient jdbc;

	EntryClient user;

	@BeforeEach
	void prepare() throws Exception {
		ai.reset();
		BrowserReadings.answerWith(ai);
		ai.answer("suggest_details", request -> """
				{"part_of_speech": "noun", "phonetic": "/ˈmare/", "phonetic_native": "MA-re",
				 "pronunciation_note_native": "Vurgu ilk hecede.", "level": "A2", "definition_target": "acqua salata",
				 "example_sentence": "Il mare è calmo.", "example_translation": "Deniz sakin.", "synonyms": "",
				 "antonyms": "", "word_family": "marino: denizle ilgili"}""");
		ai.answer("review_pronunciation", request -> """
				{"phonetic": "/ˈmare/", "phonetic_native": "MA-re", "pronunciation_note_native": "Vurgu ilk hecede.",
				 "reliable": true}""");
		user = EntryClient.withNewNotebook(port);
	}

	@Test
	void aTextIsWrittenInTheRequestedLengthAndAudited() throws Exception {
		var written = user.post("/reading/passage", "{\"length\": \"tiny\", \"theme\": \"sport\"}");
		assertThat(written.statusCode()).as(written.body()).isEqualTo(200);
		assertThat(written.headers().firstValue("Cache-Control")).hasValueSatisfying(value -> assertThat(value).contains("no-store"));
		assertThat(read(written, "$.title").toString()).isEqualTo("Una giornata al mare");
		assertThat(read(written, "$.level").toString()).as("without words the level is A2").isEqualTo("A2");
		assertThat(read(written, "$.target_code").toString()).isEqualTo("it");
		assertThat(ReadingRules.wordCount(read(written, "$.passage"))).isBetween(80, 120);
		assertThat(ai.operations()).containsExactly("reading_passage", "reading_audit");
		assertThat(ai.lastInput("reading_passage")).contains("\"theme\":\"sport\"", "\"min\":80", "\"Italian\"");
	}

	@Test
	void aTextOfTheWrongLengthIsRewrittenOnceThenRefused() throws Exception {
		ai.answer("reading_passage", request -> BrowserReadings.passage("Corto", 30));
		var repaired = user.post("/reading/passage", "{\"length\": \"tiny\"}");
		assertThat(repaired.statusCode()).as(repaired.body()).isEqualTo(200);
		assertThat(ai.operations()).containsExactly("reading_passage", "reading_passage_length", "reading_audit");
		assertThat(ai.lastInput("reading_passage_length")).contains("\"previous_word_count\":30");

		ai.answer("reading_passage_length", request -> BrowserReadings.passage("Corto", 30));
		assertError(user.post("/reading/passage", "{\"length\": \"tiny\"}"), 503, "reading_length_unmet");
	}

	@Test
	void notebookWordsGuideTheTextAndTheirLevel() throws Exception {
		int word = user.word("spiaggia", "kumsal", "\"level\": \"B1\"");
		// Only a finished lesson can make a word learned.
		jdbc.sql("update words set learning_status = 'LEARNED' where id = ?").param(word).update();
		user.word("onda", "dalga");

		var written = user.post("/reading/passage", "{\"source\": \"notebook\", \"topic_selection\": \"none\"}");
		assertThat(read(written, "$.level").toString()).isEqualTo("B1");
		assertThat(ai.lastInput("reading_passage")).contains("spiaggia", "kumsal").doesNotContain("onda");

		assertError(user.post("/reading/passage",
				"{\"source\": \"selected\", \"word_ids\": [%d, 999999], \"topic_selection\": \"none\"}".formatted(word)),
				400, "invalid_selection");
	}

	@Test
	void questionsCarryTheirAnswersOnlyInsideTheReceipt() throws Exception {
		assertError(user.post("/reading/questions", "{\"passage\": \"Troppo corto.\"}"), 400, "reading_too_short");

		String passage = BrowserReadings.text(60);
		var made = questions(passage);
		assertThat(made.statusCode()).as(made.body()).isEqualTo(200);
		assertThat(read(made, "$.questions.length()").toString()).isEqualTo("4");
		assertThat(made.body()).doesNotContain("\"answer\"", "evidence", "Metinde");
		assertThat(read(made, "$.token").toString()).contains(".");
	}

	@Test
	void questionsWithoutEvidenceAreWrittenAgainWithTheProblemNamed() throws Exception {
		AtomicInteger calls = new AtomicInteger();
		String passage = BrowserReadings.text(60);
		ai.answer("reading_questions", request -> calls.incrementAndGet() == 1
				? BrowserReadings.questions("Una frase inventata dal modello") : BrowserReadings.questions(passage));
		assertThat(questions(passage).statusCode()).isEqualTo(200);
		assertThat(ai.operations()).containsExactly("reading_questions", "reading_questions", "reading_audit");
		assertThat(ai.lastInput("reading_questions")).contains("problems_to_fix");

		ai.answer("reading_questions", request -> BrowserReadings.questions("Sempre inventata dal modello"));
		assertError(questions(passage), 503, "invalid_response");
	}

	@Test
	void theAuditCorrectsOnlyTheNativeExplanations() throws Exception {
		ai.answer("reading_audit", request -> """
				{"valid": true, "issues": [], "edits": [{"field": "questions.1.explanation", "text": "Düzeltilmiş açıklama."}]}""");
		String passage = BrowserReadings.text(60);
		String token = read(questions(passage), "$.token");
		var kept = archive(UUID.randomUUID(), passage, token);
		String runId = read(kept, "$.run_id");
		var checked = user.post("/reading/history/" + runId + "/answer", "{\"index\": 1, \"option\": 0}");
		assertThat(read(checked, "$.result.explanation").toString()).isEqualTo("Düzeltilmiş açıklama.");

		ai.answer("reading_audit", request -> """
				{"valid": true, "issues": [], "edits": [{"field": "questions.1.question", "text": "Altro?"}]}""");
		assertError(questions(passage), 503, "invalid_response");
	}

	@Test
	void aReadingIsKeptOnceAndFinishedWhenEveryQuestionIsChecked() throws Exception {
		String passage = BrowserReadings.text(60);
		String token = read(questions(passage), "$.token");
		UUID runId = UUID.randomUUID();

		var kept = archive(runId, passage, token);
		assertThat(kept.statusCode()).as(kept.body()).isEqualTo(200);
		assertThat(read(kept, "$.title").toString()).isEqualTo("Una giornata al mare");
		assertThat(read(kept, "$.results").toString()).isEqualTo("[]");
		assertThat(read(kept, "$.selections").toString()).isEqualTo("[null,null,null,null]");
		var again = archive(runId, passage, "expired.receipt");
		assertThat(again.statusCode()).as("a repeated request finds the kept reading").isEqualTo(200);
		assertThat(this.<List<Object>>json(user.get("/reading/history"), "$.items")).hasSize(1);

		var first = user.post("/reading/history/" + runId + "/answer", "{\"index\": 0, \"option\": 1}");
		assertThat(read(first, "$.result.correct").toString()).isEqualTo("false");
		assertThat(read(first, "$.result.answer").toString()).isEqualTo("0");
		var changed = user.post("/reading/history/" + runId + "/answer", "{\"index\": 0, \"option\": 0}");
		assertThat(read(changed, "$.result.selected").toString()).as("a checked answer stays").isEqualTo("1");
		assertThat(practiced()).as("not finished yet").isZero();

		for (int index = 1; index < 4; index++) {
			user.post("/reading/history/" + runId + "/answer", "{\"index\": %d, \"option\": 0}".formatted(index));
		}
		var opened = user.get("/reading/history/" + runId);
		assertThat(read(opened, "$.results[*].correct").toString()).isEqualTo("[false,true,true,true]");
		assertThat(read(user.get("/reading/history"), "$.items[0].correct_count").toString()).isEqualTo("3");
		assertThat(practiced()).isEqualTo(1);
		String today = read(user.get("/stats/daily"), "$[-1].day");
		var day = user.get("/stats/days/" + today);
		assertThat(read(day, "$.practices[*].mode").toString()).isEqualTo("[\"reading\"]");
		assertThat(Instant.parse(read(day, "$.practices[0].practiced_at").toString())).isBefore(Instant.now());

		user.post("/reading/history/" + runId + "/answer", "{\"index\": 3, \"option\": 2}");
		assertThat(user.delete("/reading/history/" + runId).statusCode()).isEqualTo(204);
		assertError(user.get("/reading/history/" + runId), 404, "reading_history_missing");
		assertThat(practiced()).as("the practice stays in the statistics").isEqualTo(1);
	}

	@Test
	void theFifthOptionOfAQuestionCanBeChosen() throws Exception {
		String passage = BrowserReadings.text(60);
		ai.answer("reading_questions", request -> BrowserReadings.questions(passage)
			.replace("[\"Marco\",\"Luca\",\"Anna\"]", "[\"Marco\",\"Luca\",\"Anna\",\"Sara\",\"Paolo\"]"));
		UUID runId = UUID.randomUUID();
		archive(runId, passage, read(questions(passage), "$.token"));

		var fifth = user.post("/reading/history/" + runId + "/answer", "{\"index\": 0, \"option\": 4}");
		assertThat(fifth.statusCode()).as(fifth.body()).isEqualTo(200);
		assertThat(read(fifth, "$.result.selected").toString()).isEqualTo("4");
	}

	@Test
	void aReceiptWorksOnlyForItsOwnTextUserAndNotebook() throws Exception {
		String passage = BrowserReadings.text(60);
		String token = read(questions(passage), "$.token");
		assertError(archive(UUID.randomUUID(), passage + " Aggiunto.", token), 400, "invalid_selection");
		assertError(archive(UUID.randomUUID(), passage, token.substring(0, token.length() - 2) + "00"), 400,
				"invalid_selection");

		var other = EntryClient.withNewNotebook(user.browser, "es");
		assertError(other.post("/reading/history", archiveJson(UUID.randomUUID(), passage, token)), 400,
				"invalid_selection");
		var stranger = EntryClient.withNewNotebook(port);
		assertError(stranger.post("/reading/history", archiveJson(UUID.randomUUID(), passage, token)), 400,
				"invalid_selection");
	}

	@Test
	void otherUsersReadingsCannotBeSeen() throws Exception {
		String passage = BrowserReadings.text(60);
		UUID runId = UUID.randomUUID();
		archive(runId, passage, read(questions(passage), "$.token"));

		var stranger = EntryClient.forNotebook(EntryClient.withNewNotebook(port).browser, user.notebook.substring(15));
		assertError(stranger.get("/reading/history/" + runId), 404, "notebook_not_found");
		assertError(stranger.get("/reading/history"), 404, "notebook_not_found");
		assertError(stranger.post("/reading/history/" + runId + "/answer", "{\"index\": 0, \"option\": 0}"), 404,
				"notebook_not_found");
		assertError(stranger.post("/reading/explain", selection(passage, "mare")), 404, "notebook_not_found");
		assertThat(stranger.delete("/reading/history/" + runId).statusCode()).isEqualTo(404);
		assertThat(user.get("/reading/history/" + runId).statusCode()).isEqualTo(200);
	}

	@Test
	void theHistoryIsSearchedPagedAndSorted() throws Exception {
		String passage = BrowserReadings.text(60);
		for (int i = 0; i < 9; i++) {
			user.post("/reading/history", archiveJson(UUID.randomUUID(), passage, read(questions(passage), "$.token"),
					"own", i == 4 ? "Il Ponte di Ferro" : "Testo " + i));
		}
		var first = user.get("/reading/history");
		assertThat(read(first, "$.total_pages").toString()).isEqualTo("2");
		assertThat(read(first, "$.items[0].title").toString()).isEqualTo("Testo 8");
		assertThat(read(user.get("/reading/history?page=9"), "$.page").toString()).isEqualTo("2");
		assertThat(read(user.get("/reading/history?sort=oldest"), "$.items[0].title").toString()).isEqualTo("Testo 0");
		assertThat(read(user.get("/reading/history?q=ponte%20di"), "$.items[*].title").toString())
			.isEqualTo("[\"Il Ponte di Ferro\"]");
		assertThat(user.get("/reading/history?sort=random").statusCode()).isEqualTo(400);
	}

	@Test
	void aWordFromTheTextIsExplainedPreparedAndSavedOnce() throws Exception {
		String passage = BrowserReadings.text(40);
		var explained = user.post("/reading/explain", selection(passage, "mare"));
		assertThat(explained.statusCode()).as(explained.body()).isEqualTo(200);
		assertThat(read(explained, "$.term").toString()).isEqualTo("mare");
		assertThat(read(explained, "$.example").toString()).isEqualTo("Marco va al mare con sua sorella.");
		assertThat((Object) read(explained, "$.existing_id")).isNull();
		assertThat(ai.lastInput("reading_explain")).contains("\"requested_notebook\":\"auto\"", "\"start\":12");

		var prepared = user.post("/reading/prepare", "{\"token\": \"%s\"}".formatted(read(explained, "$.token").toString()));
		assertThat(prepared.statusCode()).as(prepared.body()).isEqualTo(200);
		assertThat(read(prepared, "$.level").toString()).as("the level shown with the explanation").isEqualTo("A1");
		assertThat(read(prepared, "$.details.phonetic_native").toString()).isEqualTo("MA-re");
		String token = read(prepared, "$.token");

		var saved = user.post("/reading/save", "{\"tokens\": [\"%s\", \"%s\"]}".formatted(token, token));
		assertThat(saved.statusCode()).as(saved.body()).isEqualTo(200);
		assertThat(read(saved, "$.added").toString()).isEqualTo("{words=1, topics=0}");
		int id = read(saved, "$.saved[0].id");
		assertThat(read(saved, "$.saved[1].id").toString()).as("the same entry twice is added once").isEqualTo(String.valueOf(id));
		var word = user.get("/words/" + id);
		assertThat(this.<Map<String, Object>>json(word, "$.meanings")).isEqualTo(Map.of("tr", "deniz", "en", "sea"));
		assertThat(read(word, "$.example_sentence").toString()).as("the example comes from the text")
			.isEqualTo("Marco va al mare con sua sorella.");
		assertThat(read(word, "$.part_of_speech").toString()).isEqualTo("noun");

		var resaved = user.post("/reading/save", "{\"tokens\": [\"%s\"]}".formatted(token));
		assertThat(read(resaved, "$.added").toString()).isEqualTo("{words=0, topics=0}");
		var known = user.post("/reading/explain", selection(passage, "mare"));
		assertThat(read(known, "$.existing_id").toString()).isEqualTo(String.valueOf(id));
		assertThat((Object) read(known, "$.token")).isNull();
	}

	@Test
	void theSameTermWithAnotherMeaningAsksTheAiAndKeepsADifferentSense() throws Exception {
		int sea = user.word("mare", "okyanus");
		String passage = BrowserReadings.text(40);
		var different = user.post("/reading/explain", selection(passage, "mare"));
		assertThat((Object) read(different, "$.existing_id")).isNull();
		assertThat(ai.lastInput("reading_same_entry")).contains("okyanus");

		ai.answer("reading_same_entry", request -> "{\"existing_id\": %d}".formatted(sea));
		var same = user.post("/reading/explain", selection(passage, "mare"));
		assertThat(read(same, "$.existing_id").toString()).isEqualTo(String.valueOf(sea));

		ai.answer("reading_same_entry", request -> "{\"existing_id\": 424242}");
		assertThat((Object) read(user.post("/reading/explain", selection(passage, "mare")), "$.existing_id"))
			.as("an id that is not one of the candidates is ignored").isNull();
	}

	@Test
	void aSelectionCuttingAWordIsGuidanceWithoutTheAi() throws Exception {
		String passage = BrowserReadings.text(40);
		int start = passage.indexOf("are");
		var cut = user.post("/reading/explain", """
				{"passage": "%s", "selection": "are", "start": %d, "end": %d}""".formatted(passage, start, start + 3));
		assertThat(read(cut, "$.reason").toString()).isEqualTo("incomplete_selection");
		assertThat(ai.operations()).isEmpty();

		assertError(user.post("/reading/explain", """
				{"passage": "%s", "selection": "mare", "start": 0, "end": 4}""".formatted(passage)), 400,
				"invalid_selection");
	}

	@Test
	void selectionsCountCharactersLikeTheBrowser() throws Exception {
		String passage = "🙂🙂 " + BrowserReadings.OPENING;
		var explained = user.post("/reading/explain", selection(passage, "mare"));
		assertThat(explained.statusCode()).as(explained.body()).isEqualTo(200);
		assertThat(read(explained, "$.term").toString()).isEqualTo("mare");
		assertThat(ai.lastInput("reading_explain")).contains("\"start\":%d".formatted(codePoints(passage, "mare")));
	}

	@Test
	void aWordComesWithTwoWrongMeaningsToGuessBetween() throws Exception {
		String passage = BrowserReadings.text(40);
		var explained = user.post("/reading/explain", selection(passage, "sorella"));
		assertThat(read(explained, "$.other_meanings").toString()).isEqualTo("[\"anne\",\"komşu\"]");

		ai.answer("reading_explain", request -> BrowserReadings.analysis("word", true, "mare", "deniz", "noun",
				"Marco va al mare con sua sorella.", "", "Deniz ", "göl"));
		var repeated = user.post("/reading/explain", selection(passage, "mare"));
		assertThat(read(repeated, "$.other_meanings").toString()).as("one of them is the right meaning")
			.isEqualTo("[]");
	}

	@Test
	void anUnclearSelectionExplainsWhyAndCannotBeCollected() throws Exception {
		String passage = BrowserReadings.text(40);
		var unclear = user.post("/reading/explain", selection(passage, "sua"));
		assertThat(read(unclear, "$.reliable").toString()).isEqualTo("false");
		assertThat(read(unclear, "$.reason").toString()).isEqualTo("insufficient_context");
		assertThat((Object) read(unclear, "$.token")).isNull();
	}

	@Test
	void aWholeSentenceMustBecomeAGrammarTopic() throws Exception {
		String passage = BrowserReadings.text(40);
		AtomicInteger calls = new AtomicInteger();
		ai.answer("reading_explain", request -> calls.incrementAndGet() == 1
				? BrowserReadings.analysis("word", true, "mare", "deniz", "noun", "Marco va al mare con sua sorella.", "")
				: BrowserReadings.explain(request));
		var topic = user.post("/reading/explain", selection(passage, "Marco va al mare con sua sorella."));
		assertThat(topic.statusCode()).as(topic.body()).isEqualTo(200);
		assertThat(read(topic, "$.kind").toString()).isEqualTo("topic");
		assertThat(ai.lastInput("reading_explain")).contains("problems_to_fix", "relative clause");

		String token = read(user.post("/reading/prepare", "{\"token\": \"%s\"}".formatted(read(topic, "$.token").toString())),
				"$.token");
		var saved = user.post("/reading/save", "{\"tokens\": [\"%s\"]}".formatted(token));
		assertThat(read(saved, "$.added").toString()).isEqualTo("{words=0, topics=1}");
		var created = user.get("/topics/" + read(saved, "$.saved[0].id"));
		assertThat(read(created, "$.description").toString()).isEqualTo(
				"Şu anda olan ya da her zaman olan işleri anlatır.\n\nMarco va al mare con sua sorella.\nMarco kız kardeşiyle denize gider.");
		assertThat(ai.operations()).as("a topic needs no dictionary details").doesNotContain("suggest_details");
	}

	@Test
	void editingTheTermTranslatesTheHelperMeaningAndRefreshesTheExample() throws Exception {
		String passage = BrowserReadings.text(40);
		String explained = read(user.post("/reading/explain", selection(passage, "mare")), "$.token");
		int calls = ai.operations().size();
		var revised = user.post("/reading/revise", revision(explained, "spiaggia", "kumsal"));
		assertThat(revised.statusCode()).as(revised.body()).isEqualTo(200);
		assertThat(ai.operations()).as("an entry that may never be kept costs nothing").hasSize(calls);

		revised = user.post("/reading/prepare", "{\"token\": \"%s\"}".formatted(read(revised, "$.token").toString()));
		assertThat(revised.statusCode()).as(revised.body()).isEqualTo(200);
		assertError(user.post("/reading/revise", revision(read(revised, "$.token"), "mare", "deniz")), 400,
				"invalid_selection");
		assertThat(this.<Map<String, Object>>json(revised, "$.meanings")).isEqualTo(Map.of("tr", "kumsal", "en", "beach"));
		assertThat(read(revised, "$.example").toString()).isEqualTo("Il mare è calmo.");
		assertThat(read(revised, "$.level").toString()).isEqualTo("B1");
		assertThat(ai.lastInput("reading_meanings")).contains("\"term\":\"spiaggia\"", "\"languages\":[\"en\"]");

		var saved = user.post("/reading/save", "{\"tokens\": [\"%s\"]}".formatted(read(revised, "$.token").toString()));
		var word = user.get("/words/" + read(saved, "$.saved[0].id"));
		assertThat(read(word, "$.term").toString()).isEqualTo("spiaggia");
		assertThat(read(word, "$.level").toString()).isEqualTo("B1");
	}

	@Test
	void oneBadReceiptSavesNothing() throws Exception {
		String passage = BrowserReadings.text(40);
		String explained = read(user.post("/reading/explain", selection(passage, "mare")), "$.token");
		String prepared = read(user.post("/reading/prepare", "{\"token\": \"%s\"}".formatted(explained)), "$.token");

		assertError(user.post("/reading/save", "{\"tokens\": [\"%s\", \"%s\"]}".formatted(prepared, explained)), 400,
				"invalid_selection");
		assertError(user.post("/reading/save", "{\"tokens\": [\"%s\", \"broken\"]}".formatted(prepared)), 400,
				"invalid_selection");
		assertThat(user.terms("")).isEmpty();
	}

	@Test
	void requestsSentTogetherFinishAReadingAndAddAnEntryOnce() throws Exception {
		String passage = BrowserReadings.text(60);
		UUID runId = UUID.randomUUID();
		archive(runId, passage, read(questions(passage), "$.token"));
		for (int index = 0; index < 3; index++) {
			user.post("/reading/history/" + runId + "/answer", "{\"index\": %d, \"option\": 0}".formatted(index));
		}
		for (var response : together(4, client -> client.post("/reading/history/" + runId + "/answer",
				"{\"index\": 3, \"option\": 0}"))) {
			assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		}
		assertThat(practiced()).isEqualTo(1);
		assertThat(read(user.get("/reading/history"), "$.items[0].correct_count").toString()).isEqualTo("4");

		String explained = read(user.post("/reading/explain", selection(passage, "mare")), "$.token");
		String prepared = read(user.post("/reading/prepare", "{\"token\": \"%s\"}".formatted(explained)), "$.token");
		List<Object> ids = new ArrayList<>();
		for (var response : together(3, client -> client.post("/reading/save",
				"{\"tokens\": [\"%s\"]}".formatted(prepared)))) {
			assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
			ids.add(read(response, "$.saved[0].id"));
		}
		assertThat(ids).as("every request finds the one word").containsOnly(ids.getFirst());
		assertThat(user.terms("")).containsExactly("mare");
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
				var tab = EntryClient.forNotebook(browser, user.notebook.substring(15));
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

	private HttpResponse<String> questions(String passage) throws Exception {
		return user.post("/reading/questions", JSON.writeValueAsString(Map.of("passage", passage)));
	}

	private HttpResponse<String> archive(UUID runId, String passage, String token) throws Exception {
		return user.post("/reading/history", archiveJson(runId, passage, token));
	}

	private static String archiveJson(UUID runId, String passage, String token) {
		return archiveJson(runId, passage, token, "generate", "Una giornata al mare");
	}

	private static String archiveJson(UUID runId, String passage, String token, String source, String title) {
		return JSON.writeValueAsString(Map.of("run_id", runId.toString(), "passage", passage, "source", source,
				"title", title, "level", "A2", "question_token", token));
	}

	private static String selection(String passage, String selected) {
		int start = codePoints(passage, selected);
		return JSON.writeValueAsString(Map.of("passage", passage, "selection", selected, "start", start, "end",
				start + selected.codePointCount(0, selected.length())));
	}

	private static int codePoints(String passage, String selected) {
		return passage.codePointCount(0, passage.indexOf(selected));
	}

	private static String revision(String token, String term, String meaning) {
		return JSON.writeValueAsString(Map.of("token", token, "term", term, "meaning", meaning, "description", "",
				"level", "B1"));
	}

	private int practiced() throws Exception {
		List<Integer> days = read(user.get("/stats/daily"), "$[*].practiced");
		return days.stream().mapToInt(Integer::intValue).sum();
	}

	private <T> T json(HttpResponse<String> response, String path) {
		return read(response, path);
	}

}
