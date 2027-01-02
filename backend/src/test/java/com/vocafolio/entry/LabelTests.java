package com.vocafolio.entry;

import static com.vocafolio.ApiAssertions.assertError;
import static com.vocafolio.ApiAssertions.read;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import java.util.List;

import com.vocafolio.ApiAssertions;
import com.vocafolio.TestcontainersConfiguration;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
class LabelTests {

	@LocalServerPort
	int port;

	@Autowired
	JdbcClient jdbc;

	EntryClient user;

	@BeforeEach
	void signUp() throws Exception {
		user = EntryClient.withNewNotebook(port);
	}

	@Test
	void labelsAreKeptPerScopeInTheirOrder() throws Exception {
		int first = user.label("word", "Yemek");
		int second = user.label("word", "Seyahat");
		int topic = user.label("topic", "Yemek");

		assertThat(ids("word")).containsExactly(first, second);
		assertThat(ids("topic")).containsExactly(topic);

		var reordered = user.put("/labels/order?scope=word", "{\"label_ids\": [%d, %d]}".formatted(second, first));
		assertThat(reordered.statusCode()).isEqualTo(200);
		assertThat(ids("word")).containsExactly(second, first);

		// A new label still goes to the end after one was deleted.
		user.delete("/labels/" + second);
		int third = user.label("word", "Spor");
		assertThat(ids("word")).containsExactly(first, third);
	}

	@Test
	void incompleteOrderIsRefused() throws Exception {
		int first = user.label("word", "a");
		int second = user.label("word", "b");
		int topic = user.label("topic", "c");

		assertError(user.put("/labels/order?scope=word", "{\"label_ids\": [%d]}".formatted(second)), 409,
				"label_list_changed");
		assertError(user.put("/labels/order?scope=word", "{\"label_ids\": [%d, %d, %d]}".formatted(second, first, topic)),
				404, "label_not_found");
		assertThat(ids("word")).containsExactly(first, second);
	}

	@Test
	void namesAreUniqueIgnoringCase() throws Exception {
		user.label("word", "Çiçek");
		int other = user.label("word", "Kir");
		user.label("word", "Kır");

		assertError(user.post("/labels?scope=word", "{\"name\": \" çiçek \"}"), 409, "label_exists");
		assertError(user.put("/labels/" + other, "{\"name\": \"ÇiÇEK\"}"), 409, "label_exists");
		assertThat(user.put("/labels/" + other, "{\"name\": \"KiR\"}").statusCode()).isEqualTo(200);
	}

	@Test
	void nameAndColorAreValidated() throws Exception {
		assertError(user.post("/labels?scope=word", "{\"name\": \"  \"}"), 422, "validation_error");
		assertError(user.post("/labels?scope=word", "{\"name\": \"a\", \"color\": \"red\"}"), 422, "validation_error");
		assertError(user.post("/labels?scope=other", "{\"name\": \"a\"}"), 400, "bad_request");

		var created = user.post("/labels?scope=word", "{\"name\": \" a \", \"color\": \"#22C55E\"}");
		assertThat(ApiAssertions.<String>read(created, "$.name")).isEqualTo("a");
		assertThat(ApiAssertions.<String>read(created, "$.color")).isEqualTo("#22c55e");
	}

	@Test
	void deletingALabelKeepsItsWords() throws Exception {
		int label = user.label("word", "Yemek");
		int word = user.word("pane", "ekmek", "", label);

		assertThat(user.delete("/labels/" + label).statusCode()).isEqualTo(204);

		var read = user.get("/words/" + word);
		assertThat(read.statusCode()).isEqualTo(200);
		assertThat(ApiAssertions.<List<Object>>read(read, "$.labels")).isEmpty();
	}

	@Test
	void labelsOfAnotherUserOrNotebookAreNotFound() throws Exception {
		int label = user.label("word", "Yemek");
		var stranger = EntryClient.withNewNotebook(port);
		var otherNotebook = EntryClient.withNewNotebook(user.browser, "es");

		assertError(stranger.browser.get(user.notebook + "/labels?scope=word"), 404, "notebook_not_found");
		assertError(stranger.browser.delete(user.notebook + "/labels/" + label), 404, "notebook_not_found");
		assertError(stranger.delete("/labels/" + label), 404, "label_not_found");
		assertError(otherNotebook.put("/labels/" + label, "{\"name\": \"x\"}"), 404, "label_not_found");
		assertThat(ids("word")).containsExactly(label);
	}

	/** The server refuses these before; the database must refuse them on its own too. */
	@Test
	void databaseKeepsLabelsInTheirNotebookAndScope() throws Exception {
		var otherNotebook = EntryClient.withNewNotebook(user.browser, "es");
		int wordLabel = user.label("word", "Yemek");
		int topicLabel = user.label("topic", "Yemek");
		int word = user.word("pane", "ekmek", "");
		int topic = read(user.post("/topics",
				"{\"title\": \"Articoli\", \"description\": \"Tanımlıklar\", \"label_ids\": []}"), "$.id");

		for (int label : List.of(topicLabel, otherNotebook.label("word", "Yemek"))) {
			assertRefused("insert into word_labels (word_id, label_id) values (?, ?)", word, label);
		}
		for (int label : List.of(wordLabel, otherNotebook.label("topic", "Yemek"))) {
			assertRefused("insert into topic_labels (topic_id, label_id) values (?, ?)", topic, label);
		}
		assertThat(jdbc.sql("insert into word_labels (word_id, label_id) values (?, ?)").params(word, wordLabel).update())
			.isOne();
		assertThat(
				jdbc.sql("insert into topic_labels (topic_id, label_id) values (?, ?)").params(topic, topicLabel).update())
			.isOne();
	}

	private void assertRefused(String sql, int entry, int label) {
		assertThatExceptionOfType(DataIntegrityViolationException.class)
			.isThrownBy(() -> jdbc.sql(sql).params(entry, label).update())
			.withMessageContaining("does not belong to the notebook");
	}

	private List<Integer> ids(String scope) throws Exception {
		return read(user.get("/labels?scope=" + scope), "$[*].id");
	}

}
