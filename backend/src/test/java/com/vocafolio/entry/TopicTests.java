package com.vocafolio.entry;

import static com.vocafolio.ApiAssertions.assertError;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;

import com.vocafolio.ApiAssertions;
import com.vocafolio.TestcontainersConfiguration;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
class TopicTests {

	@LocalServerPort
	int port;

	@Autowired
	JdbcTemplate jdbc;

	EntryClient user;

	@BeforeEach
	void signUp() throws Exception {
		user = EntryClient.withNewNotebook(port);
	}

	@Test
	void createdTopicIsReadBackInFull() throws Exception {
		int label = user.label("topic", "Gramer");

		var created = user.post("/topics", topicJson(" Passato prossimo ", " Geçmiş zaman ", "\"level\": \"A2\"", label));

		assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
		assertThat(this.<Map<String, Object>>json(created, "$")).containsEntry("title", "Passato prossimo")
			.containsEntry("description", "Geçmiş zaman")
			.containsEntry("level", "A2")
			.containsEntry("learning_status", "new")
			.containsEntry("version", 0);
		assertThat(this.<List<Integer>>json(created, "$.labels[*].id")).containsExactly(label);
		assertThat(user.get("/topics/" + json(created, "$.id")).body()).isEqualTo(created.body());
	}

	@Test
	void descriptionIsRequired() throws Exception {
		assertError(user.post("/topics", "{\"title\": \"Articoli\", \"label_ids\": []}"), 422, "missing_description");
		assertError(user.post("/topics", topicJson("Articoli", "  ", "")), 422, "missing_description");
		int id = topic("Articoli", "Tanımlıklar");
		assertError(user.put("/topics/" + id, topicJson("Articoli", "", "\"version\": 0")), 422,
				"missing_description");
		assertThat(this.<String>json(user.get("/topics/" + id), "$.description")).isEqualTo("Tanımlıklar");
	}

	@Test
	void updateReplacesTheTopicUnlessTheFormIsOutdated() throws Exception {
		int id = topic("Articoli", "Tanımlıklar", "\"level\": \"A1\"", user.label("topic", "Gramer"));

		var updated = user.put("/topics/" + id, topicJson("Gli articoli", "Yeni", "\"version\": 0"));

		assertThat(updated.statusCode()).as(updated.body()).isEqualTo(200);
		assertThat(this.<Map<String, Object>>json(updated, "$")).containsEntry("title", "Gli articoli")
			.containsEntry("level", null)
			.containsEntry("labels", List.of())
			.containsEntry("version", 1);
		assertError(user.put("/topics/" + id, topicJson("Eski", "Eski", "\"version\": 0")), 409, "entry_changed");
	}

	@Test
	void statusAndLabelsWorkAsForWords() throws Exception {
		int id = topic("Articoli", "Tanımlıklar");
		int label = user.label("topic", "Gramer");
		int wordLabel = user.label("word", "Gramer");

		assertError(user.put("/topics/" + id + "/status", "{\"status\": \"learned\"}"), 409, "complete_learning_first");
		assertThat(this.<String>json(user.put("/topics/" + id + "/status", "{\"status\": \"learning\"}"),
				"$.learning_status")).isEqualTo("learning");

		assertError(user.put("/topics/" + id + "/labels/" + wordLabel, ""), 404, "label_not_found");
		assertThat(this.<List<Integer>>json(user.put("/topics/" + id + "/labels/" + label, ""), "$.labels[*].id"))
			.containsExactly(label);
		assertThat(this.<List<Integer>>json(user.delete("/topics/" + id + "/labels/" + label), "$.labels")).isEmpty();
	}

	@Test
	void listSearchesFiltersAndSorts() throws Exception {
		int label = user.label("topic", "Işık");
		topic("Verbi", "Fiiller", "\"level\": \"B1\"", label);
		topic("Articoli", "İsimlerin önündeki 50%", "\"level\": \"A1\"");
		topic("È o e", "Yazım");

		assertThat(titles("search=verbi")).containsExactly("Verbi");
		assertThat(titles("search=isimlerin")).containsExactly("Articoli");
		assertThat(titles("search=isik")).isEmpty();
		assertThat(titles("search=I%C5%9EIK")).containsExactly("Verbi");
		assertThat(titles("search=%25")).containsExactly("Articoli");
		assertThat(titles("level=A1&level=B1&label_id=" + label)).containsExactly("Verbi");
		assertThat(titles("sort=term_asc")).containsExactly("Articoli", "È o e", "Verbi");
		assertThat(titles("sort=level_desc")).containsExactly("Verbi", "Articoli", "È o e");
		assertThat(titles("sort=created_desc&page=7&page_size=2")).containsExactly("Verbi");
		assertThat(this.<Map<String, Object>>json(user.get("/topics/counts"), "$")).containsEntry("total", 3)
			.containsEntry("new", 3);
		assertThat(this.<List<String>>json(user.get("/topics/export"), "$[*].title")).containsExactly("Verbi",
				"Articoli", "È o e");
	}

	@Test
	void topicsOfAnotherUserOrNotebookAreNotFound() throws Exception {
		int id = topic("Articoli", "Tanımlıklar");
		var stranger = EntryClient.withNewNotebook(port);
		var otherNotebook = EntryClient.withNewNotebook(user.browser, "es");

		for (String path : List.of("/topics", "/topics/counts", "/topics/export", "/topics/" + id)) {
			assertError(stranger.browser.get(user.notebook + path), 404, "notebook_not_found");
		}
		assertError(stranger.browser.post(user.notebook + "/topics/import", "{\"rows\": []}"), 404,
				"notebook_not_found");
		for (EntryClient other : List.of(stranger, otherNotebook)) {
			assertError(other.get("/topics/" + id), 404, "topic_not_found");
			assertError(other.put("/topics/" + id, topicJson("x", "y", "\"version\": 0")), 404, "topic_not_found");
			assertError(other.delete("/topics/" + id), 404, "topic_not_found");
		}
		assertThat(titles("")).containsExactly("Articoli");
	}

	@Test
	void topicsCanBeDeletedAloneAndWithTheirNotebook() throws Exception {
		int label = user.label("topic", "Gramer");
		int first = topic("Articoli", "Tanımlıklar", "", label);
		int second = topic("Verbi", "Fiiller", "", label);

		assertThat(user.delete("/topics/" + first).statusCode()).isEqualTo(204);
		assertThat(titles("")).containsExactly("Verbi");

		jdbc.update("delete from notebooks where id = (select notebook_id from topics where id = ?)", second);
		assertThat(jdbc.queryForObject("select count(*) from topics where id = ?", Integer.class, second)).isZero();
	}

	@Test
	void importReportsBadRowsAndSkipsKnownTitles() throws Exception {
		int label = user.label("topic", "Gramer");
		topic("Articoli", "Tanımlıklar");
		String rows = """
				{"rows": [
				  {"title": " ARTICOLI ", "description": "Zaten var", "labels": []},
				  {"title": "Verbi", "description": "Fiiller", "level": "A1", "labels": ["gramer", "Yeni", "yeni"]},
				  {"title": "verbi", "description": "Dosyada ikinci kez", "labels": ["Yalnız atlananda"]},
				  {"title": "Açıklamasız", "description": " ", "labels": ["Yalnız hatalıda"]},
				  {"title": " ", "description": "Başlıksız", "labels": []}
				]}""";

		var imported = user.post("/topics/import", rows);

		assertThat(imported.statusCode()).as(imported.body()).isEqualTo(200);
		assertThat(this.<Map<String, Object>>json(imported, "$")).containsEntry("created", 1)
			.containsEntry("skipped", 2);
		assertThat(this.<List<Integer>>json(imported, "$.errors[*].row")).containsExactly(4, 5);
		assertThat(this.<List<String>>json(imported, "$.errors[*].code")).containsExactly("missing_description",
				"validation_error");
		assertThat(titles("")).containsExactly("Articoli", "Verbi");
		assertThat(this.<List<String>>json(user.get("/labels?scope=topic"), "$[*].name")).containsExactly("Gramer",
				"Yeni");
		assertThat(titles("label_id=" + label)).containsExactly("Verbi");

		var again = user.post("/topics/import", rows);
		assertThat(this.<Integer>json(again, "$.created")).isZero();
	}

	private int topic(String title, String description) throws Exception {
		return topic(title, description, "");
	}

	private int topic(String title, String description, String extra, Integer... labelIds) throws Exception {
		var created = user.post("/topics", topicJson(title, description, extra, labelIds));
		assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
		return json(created, "$.id");
	}

	private static String topicJson(String title, String description, String extra, Integer... labelIds) {
		return "{\"title\": \"%s\", \"description\": \"%s\", \"label_ids\": %s%s}".formatted(title, description,
				List.of(labelIds), extra.isEmpty() ? "" : ", " + extra);
	}

	private List<String> titles(String query) throws Exception {
		return json(user.get("/topics?" + query), "$.items[*].title");
	}

	private <T> T json(HttpResponse<String> response, String path) {
		return ApiAssertions.read(response, path);
	}

}
