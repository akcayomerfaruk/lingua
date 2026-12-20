package com.lingua.notebook;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;

import com.jayway.jsonpath.JsonPath;
import com.lingua.BrowserClient;
import com.lingua.MutableClock;
import com.lingua.TestcontainersConfiguration;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;

// "-" turns the scheduled cleanup off; the tests run it by hand.
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "lingua.notebooks.cleanup-cron=-")
@Import({ TestcontainersConfiguration.class, NotebookTests.ClockConfiguration.class })
class NotebookTests {

	@LocalServerPort
	int port;

	@Autowired
	MutableClock clock;

	@Autowired
	NotebookCleanup cleanup;

	@Autowired
	JdbcTemplate jdbc;

	BrowserClient user;

	@BeforeEach
	void signUp() throws Exception {
		user = BrowserClient.withNewUser(port);
	}

	@Test
	void catalogHasTheSixLanguages() throws Exception {
		var response = user.get("/api/languages");

		assertThat(response.statusCode()).isEqualTo(200);
		assertThat(JsonPath.<List<String>>read(response.body(), "$[*].code")).containsExactly("tr", "en", "it", "es",
				"de", "fr");
		assertThat(JsonPath.<String>read(response.body(), "$[0].native_name")).isEqualTo("Türkçe");
	}

	@Test
	void createdNotebookKeepsItsHelperOrder() throws Exception {
		var created = create(user, "it", "tr", "\"fr\", \"en\", \"de\"", "clay");

		assertThat(created.statusCode()).isEqualTo(201);
		var read = user.get("/api/notebooks/" + id(created)).body();
		assertThat(JsonPath.<String>read(read, "$.target_language.code")).isEqualTo("it");
		assertThat(JsonPath.<String>read(read, "$.native_language.code")).isEqualTo("tr");
		assertThat(JsonPath.<List<String>>read(read, "$.helper_languages[*].code")).containsExactly("fr", "en", "de");
		assertThat(JsonPath.<String>read(read, "$.color")).isEqualTo("clay");
	}

	@Test
	void helpersAndColorAreOptional() throws Exception {
		var created = user.post("/api/notebooks", "{\"target_language\": \"it\", \"native_language\": \"tr\"}");

		assertThat(created.statusCode()).isEqualTo(201);
		assertThat(JsonPath.<List<String>>read(created.body(), "$.helper_languages")).isEmpty();
		assertThat(JsonPath.<String>read(created.body(), "$.color")).isEqualTo("sage");
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', value = { "it | it | ''", "xx | tr | ''", "it | xx | ''", "it | tr | \"xx\"",
			"it | tr | \"it\"", "it | tr | \"tr\"", "it | tr | \"en\", \"en\"",
			"it | tr | \"en\", \"es\", \"de\", \"fr\"" })
	void invalidLanguageChoicesAreRefused(String target, String nativeLanguage, String helpers) throws Exception {
		assertError(create(user, target, nativeLanguage, helpers, "sage"), 422, "validation_error");
		assertThat(ids(user)).isEmpty();
	}

	@Test
	void sameSetupIsRefusedEvenWithHelpersInAnotherOrder() throws Exception {
		create(user, "it", "tr", "\"en\", \"fr\"", "sage");

		assertError(create(user, "it", "tr", "\"fr\", \"en\"", "blue"), 409, "notebook_exists");
		assertThat(create(user, "it", "tr", "\"en\"", "sage").statusCode()).isEqualTo(201);
		assertThat(create(user, "it", "en", "", "sage").statusCode()).isEqualTo(201);
		assertThat(create(BrowserClient.withNewUser(port), "it", "tr", "\"en\", \"fr\"", "sage").statusCode())
			.isEqualTo(201);
	}

	@Test
	void simultaneousCreatesMakeOneNotebook() throws Exception {
		int attempts = 4;
		var barrier = new CyclicBarrier(attempts);
		List<Callable<Integer>> tasks = new ArrayList<>();
		for (int i = 0; i < attempts; i++) {
			tasks.add(() -> {
				barrier.await();
				return create(user, "it", "tr", "\"en\"", "sage").statusCode();
			});
		}

		List<Integer> statuses = new ArrayList<>();
		try (var executor = Executors.newFixedThreadPool(attempts)) {
			for (var result : executor.invokeAll(tasks)) {
				statuses.add(result.get());
			}
		}

		assertThat(statuses).containsExactlyInAnyOrder(201, 409, 409, 409);
		assertThat(ids(user)).hasSize(1);
	}

	@Test
	void reorderSavesTheWholeOrder() throws Exception {
		int first = id(create(user, "it", "tr", "", "sage"));
		int second = id(create(user, "es", "tr", "", "sage"));
		int third = id(create(user, "de", "tr", "", "sage"));
		assertThat(ids(user)).containsExactly(first, second, third);

		assertThat(reorder(user, third, first, second).statusCode()).isEqualTo(200);

		assertThat(ids(user)).containsExactly(third, first, second);
	}

	@Test
	void incompleteOrderChangesNothing() throws Exception {
		int first = id(create(user, "it", "tr", "", "sage"));
		int second = id(create(user, "es", "tr", "", "sage"));
		int foreign = id(create(BrowserClient.withNewUser(port), "it", "tr", "", "sage"));

		assertError(reorder(user, second), 409, "notebook_list_changed");
		assertError(reorder(user, second, second), 409, "notebook_list_changed");
		assertError(reorder(user, second, first, foreign), 404, "notebook_not_found");
		assertThat(ids(user)).containsExactly(first, second);
	}

	@Test
	void deletionCanBeUndoneWithinEightSeconds() throws Exception {
		int id = id(create(user, "it", "tr", "\"en\"", "sage"));

		var scheduled = user.post("/api/notebooks/" + id + "/deletion", "");

		assertThat(scheduled.statusCode()).isEqualTo(200);
		assertThat(Instant.parse(JsonPath.read(scheduled.body(), "$.expires_at")))
			.isEqualTo(clock.instant().plusSeconds(8));
		assertError(user.get("/api/notebooks/" + id), 404, "notebook_not_found");
		assertThat(ids(user)).isEmpty();
		assertThat(pendingIds(user)).containsExactly(id);

		clock.advance(Duration.ofMillis(7_999));
		cleanup.deleteExpired();

		assertThat(undo(user, id).statusCode()).isEqualTo(200);
		assertThat(undo(user, id).statusCode()).as("repeated undo").isEqualTo(200);
		assertThat(ids(user)).containsExactly(id);
		assertThat(pendingIds(user)).isEmpty();
	}

	@Test
	void deletionIsFinalAfterEightSeconds() throws Exception {
		int id = id(create(user, "it", "tr", "\"en\"", "sage"));
		user.post("/api/notebooks/" + id + "/deletion", "");

		clock.advance(Duration.ofSeconds(8));

		assertThat(pendingIds(user)).isEmpty();
		assertError(undo(user, id), 410, "undo_expired");
		cleanup.deleteExpired();
		assertError(undo(user, id), 404, "notebook_not_found");
		assertThat(jdbc.queryForObject("select count(*) from notebooks where id = ?", Integer.class, id)).isZero();
	}

	@Test
	void repeatedDeletionKeepsTheFirstDeadline() throws Exception {
		int id = id(create(user, "it", "tr", "", "sage"));
		var first = user.post("/api/notebooks/" + id + "/deletion", "");
		clock.advance(Duration.ofSeconds(5));

		var second = user.post("/api/notebooks/" + id + "/deletion", "");

		assertThat(second.statusCode()).isEqualTo(200);
		assertThat(second.body()).isEqualTo(first.body());
	}

	@Test
	void sameSetupIsBlockedOnlyWhileItsDeletionCanBeUndone() throws Exception {
		int id = id(create(user, "it", "tr", "\"en\"", "sage"));
		user.post("/api/notebooks/" + id + "/deletion", "");

		assertError(create(user, "it", "tr", "\"en\"", "sage"), 409, "notebook_deletion_pending");

		// The cleanup job has not run yet, but the undo period is over.
		clock.advance(Duration.ofSeconds(8));
		assertThat(create(user, "it", "tr", "\"en\"", "sage").statusCode()).isEqualTo(201);
	}

	@Test
	void anotherUsersNotebookIsNotFound() throws Exception {
		int id = id(create(user, "it", "tr", "", "sage"));
		var stranger = BrowserClient.withNewUser(port);

		assertThat(ids(stranger)).isEmpty();
		assertError(stranger.get("/api/notebooks/" + id), 404, "notebook_not_found");
		assertError(reorder(stranger, id), 404, "notebook_not_found");
		assertError(stranger.post("/api/notebooks/" + id + "/deletion", ""), 404, "notebook_not_found");
		assertThat(ids(user)).containsExactly(id);

		user.post("/api/notebooks/" + id + "/deletion", "");
		assertThat(pendingIds(stranger)).isEmpty();
		assertError(undo(stranger, id), 404, "notebook_not_found");
		assertThat(pendingIds(user)).containsExactly(id);
	}

	@Test
	void notebooksNeedALogin() throws Exception {
		assertError(new BrowserClient(port).get("/api/notebooks"), 401, "unauthenticated");
		assertError(new BrowserClient(port).get("/api/languages"), 401, "unauthenticated");
	}

	private static HttpResponse<String> create(BrowserClient client, String target, String nativeLanguage,
			String helpers, String color) throws Exception {
		return client.post("/api/notebooks", """
				{"target_language": "%s", "native_language": "%s", "helper_languages": [%s], "color": "%s"}"""
			.formatted(target, nativeLanguage, helpers, color));
	}

	private static HttpResponse<String> reorder(BrowserClient client, Integer... ids) throws Exception {
		return client.put("/api/notebooks/order", "{\"notebook_ids\": " + List.of(ids) + "}");
	}

	private static HttpResponse<String> undo(BrowserClient client, int id) throws Exception {
		return client.delete("/api/notebooks/" + id + "/deletion");
	}

	private static int id(HttpResponse<String> response) {
		return JsonPath.read(response.body(), "$.id");
	}

	private static List<Integer> ids(BrowserClient client) throws Exception {
		return JsonPath.read(client.get("/api/notebooks").body(), "$[*].id");
	}

	private static List<Integer> pendingIds(BrowserClient client) throws Exception {
		return JsonPath.read(client.get("/api/notebooks/deletions").body(), "$[*].notebook.id");
	}

	private static void assertError(HttpResponse<String> response, int status, String code) {
		assertThat(response.statusCode()).isEqualTo(status);
		assertThat(JsonPath.<String>read(response.body(), "$.detail.code")).isEqualTo(code);
	}

	@TestConfiguration(proxyBeanMethods = false)
	static class ClockConfiguration {

		@Bean
		@Primary
		MutableClock testClock() {
			return new MutableClock();
		}

	}

}
