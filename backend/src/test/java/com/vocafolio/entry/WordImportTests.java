package com.vocafolio.entry;

import static com.vocafolio.ApiAssertions.assertError;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import com.vocafolio.ApiAssertions;
import com.vocafolio.TestcontainersConfiguration;

import jakarta.persistence.EntityManagerFactory;

import org.hibernate.SessionFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
class WordImportTests {

	@LocalServerPort
	int port;

	@Autowired
	EntityManagerFactory entityManagerFactory;

	EntryClient user;

	@BeforeEach
	void signUp() throws Exception {
		user = EntryClient.withNewNotebook(port);
	}

	@Test
	void validRowsAreSavedAndBadRowsAreReported() throws Exception {
		var imported = importRows("\"label_name\": \" Dosya \", \"label_color\": \"#22c55e\"", create("gatto", "kedi"),
				create("cane", ""), create("", "boş"), create("x".repeat(201), "uzun"), create("casa", "ev"));

		assertThat(imported.statusCode()).as(imported.body()).isEqualTo(200);
		assertThat(this.<Map<String, Object>>json(imported, "$")).containsEntry("created", 2)
			.containsEntry("replaced", 0);
		assertThat(this.<List<Integer>>json(imported, "$.errors[*].row")).containsExactly(2, 3, 4);
		assertThat(this.<List<String>>json(imported, "$.errors[*].code")).containsExactly("missing_meaning",
				"validation_error", "validation_error");
		int label = json(imported, "$.label.id");
		assertThat(user.terms("label_id=" + label)).containsExactly("gatto", "casa");
	}

	@Test
	void importedWordIsTheSameAsOneAddedByHand() throws Exception {
		int label = user.label("word", "Hayvan");
		String details = """
				"phonetic": "a", "phonetic_native": "b", "pronunciation_note_native": "c", "part_of_speech": "noun",
				"level": "A1", "definition_target": "d", "example_sentence": "e", "example_translation": "f",
				"synonyms": "g", "antonyms": "h", "word_family": "i\"""";
		int byHand = user.word("gatto", "kedi", details, label);

		var imported = importRows("",
				"{\"action\": \"create\", \"word\": " + EntryClient.wordJson("gatto", "kedi", details, label) + "}");

		assertThat(this.<Integer>json(imported, "$.created")).as(imported.body()).isEqualTo(1);
		List<Map<String, Object>> words = json(user.get("/words?sort=created_desc"), "$.items[*]");
		Map<String, Object> expected = json(user.get("/words/" + byHand), "$");
		Map<String, Object> actual = json(user.get("/words/" + words.getFirst().get("id")), "$");
		assertThat(actual.get("id")).isNotEqualTo(byHand);
		assertThat(actual).usingRecursiveComparison()
			.ignoringFields("id", "uid", "created_at", "updated_at")
			.isEqualTo(expected);
	}

	@Test
	void existingLabelIsReusedIgnoringCase() throws Exception {
		int label = user.label("word", "Çiçek");

		var imported = importRows("\"label_name\": \"çiçek\"", create("rosa", "gül"));

		assertThat(this.<Integer>json(imported, "$.label.id")).isEqualTo(label);
	}

	@Test
	void labelIsNotCreatedWhenNoRowIsValid() throws Exception {
		var imported = importRows("\"label_name\": \"Dosya\"", create("cane", ""));

		assertThat(this.<Object>json(imported, "$.label")).isNull();
		assertThat(labelNames()).isEmpty();
	}

	@Test
	void unexpectedFailureLeavesNothingBehind() throws Exception {
		// PostgreSQL cannot store the NUL character, so the second insert fails after the first one.
		var failed = importRows("\"label_name\": \"Dosya\"", create("gatto", "kedi"), create("ca\\u0000ne", "köpek"));

		assertError(failed, 500, "internal_error");
		assertThat(user.terms("")).isEmpty();
		assertThat(labelNames()).isEmpty();
	}

	@Test
	void replacingKeepsTheLabelsAndChecksTheVersion() throws Exception {
		int label = user.label("word", "Hayvan");
		int id = user.word("gatto", "kedi", "\"synonyms\": \"micio\"", label);

		var imported = importRows("\"label_name\": \"Dosya\"", replace(id, "gatta", 0), replace(id, "gatto", 0));

		assertThat(this.<Map<String, Object>>json(imported, "$")).containsEntry("created", 0)
			.containsEntry("replaced", 1);
		assertThat(this.<List<Integer>>json(imported, "$.errors[*].row")).containsExactly(2);
		var word = user.get("/words/" + id);
		assertThat(this.<Map<String, Object>>json(word, "$")).containsEntry("term", "gatta")
			.containsEntry("synonyms", null)
			.containsEntry("version", 1);
		assertThat(this.<List<String>>json(word, "$.labels[*].name")).containsExactly("Hayvan", "Dosya");

		var outdated = importRows("", replace(id, "eski", 0));
		assertThat(this.<List<String>>json(outdated, "$.errors[*].code")).containsExactly("entry_changed");
	}

	@Test
	void wordsAndLabelsOfAnotherNotebookCannotBeUsed() throws Exception {
		var other = EntryClient.withNewNotebook(user.browser, "es");
		int foreignWord = other.word("gato", "kedi");
		int foreignLabel = other.label("word", "Hayvan");

		var imported = importRows("", replace(foreignWord, "x", 0), "{\"action\": \"replace\", \"word\": "
				+ EntryClient.wordJson("y", "y", "\"version\": 0") + "}",
				"{\"action\": \"create\", \"word\": " + EntryClient.wordJson("z", "z", "", foreignLabel) + "}");

		assertThat(this.<List<String>>json(imported, "$.errors[*].code")).containsExactly("word_not_found",
				"word_not_found", "invalid_selection");
		assertThat(other.terms("")).containsExactly("gato");
		var stranger = EntryClient.withNewNotebook(port);
		assertError(stranger.browser.post(user.notebook + "/words/import", "{\"rows\": []}"), 404,
				"notebook_not_found");
	}

	@Test
	void rowLimitIsEnforcedAndChecksDoNotQueryPerRow() throws Exception {
		assertError(importRows("", Collections.nCopies(2001, create("a", "b")).toArray(String[]::new)), 422,
				"validation_error");

		var statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
		statistics.setStatisticsEnabled(true);
		try {
			statistics.clear();
			importRows("", create("a", ""));
			long forOne = statistics.getPrepareStatementCount();
			statistics.clear();
			importRows("", Collections.nCopies(500, create("a", "")).toArray(String[]::new));
			assertThat(statistics.getPrepareStatementCount()).isEqualTo(forOne);
		}
		finally {
			statistics.setStatisticsEnabled(false);
		}

		var full = importRows("", Collections.nCopies(2000, create("a", "b")).toArray(String[]::new));
		assertThat(this.<Integer>json(full, "$.created")).isEqualTo(2000);
	}

	private HttpResponse<String> importRows(String extra, String... rows) throws Exception {
		return user.post("/words/import",
				"{\"rows\": [" + String.join(", ", rows) + "]" + (extra.isEmpty() ? "" : ", " + extra) + "}");
	}

	private static String create(String term, String meaning) {
		return "{\"action\": \"create\", \"word\": " + EntryClient.wordJson(term, meaning, "") + "}";
	}

	private static String replace(int id, String term, int version) {
		return "{\"action\": \"replace\", \"replace_word_id\": " + id + ", \"word\": "
				+ EntryClient.wordJson(term, "kedi", "\"version\": " + version) + "}";
	}

	private List<String> labelNames() throws Exception {
		return json(user.get("/labels?scope=word"), "$[*].name");
	}

	private <T> T json(HttpResponse<String> response, String path) {
		return ApiAssertions.read(response, path);
	}

}
