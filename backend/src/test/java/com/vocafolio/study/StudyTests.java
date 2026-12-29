package com.vocafolio.study;

import static com.vocafolio.ApiAssertions.assertError;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;

import com.vocafolio.ApiAssertions;
import com.vocafolio.BrowserClient;
import com.vocafolio.MutableClock;
import com.vocafolio.MutableClockConfiguration;
import com.vocafolio.TestcontainersConfiguration;
import com.vocafolio.entry.EntryClient;
import com.vocafolio.entry.EntryKind;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "vocafolio.notebooks.cleanup-cron=-")
@Import({ TestcontainersConfiguration.class, MutableClockConfiguration.class })
class StudyTests {

	/** 23:30 on 10 March in Istanbul, still the afternoon of 10 March in New York. */
	private static final Instant LATE_EVENING = Instant.parse("2026-03-10T20:30:00Z");

	@LocalServerPort
	int port;

	@Autowired
	MutableClock clock;

	@Autowired
	StudyCompletion completion;

	EntryClient user;

	@BeforeEach
	void signUp() throws Exception {
		clock.set(LATE_EVENING);
		user = client("Europe/Istanbul");
	}

	@Test
	void finishedLessonIsScheduledRecordedAndListedWhenDue() throws Exception {
		int id = user.word("gatto", "kedi");

		assertThat(finish(user, EntryKind.WORD, id)).isTrue();

		assertThat(word(id)).containsEntry("learning_status", "reviewing")
			.containsEntry("next_review_date", "2026-03-11")
			.containsEntry("learned_at", "2026-03-10T20:30:00Z");
		assertThat(daily(user)).containsExactly(day("2026-03-10", 1, 0));
		assertThat(user.terms("due=true")).isEmpty();

		// Half an hour later it is the next day in Istanbul.
		clock.advance(Duration.ofMinutes(30));
		assertThat(user.terms("due=true")).containsExactly("gatto");
		assertThat(finish(user, EntryKind.WORD, id)).isTrue();

		assertThat(word(id)).containsEntry("review_stage", 1).containsEntry("next_review_date", "2026-03-14");
		assertThat(user.terms("due=true")).isEmpty();
		assertThat(daily(user)).containsExactly(day("2026-03-10", 1, 0), day("2026-03-11", 0, 1));
	}

	@Test
	void sameMomentIsADifferentDayForUsersInOtherTimeZones() throws Exception {
		clock.set(Instant.parse("2026-03-10T22:00:00Z"));
		var newYork = client("America/New_York");
		finish(user, EntryKind.WORD, user.word("gatto", "kedi"));
		finish(newYork, EntryKind.WORD, newYork.word("gatto", "kedi"));

		assertThat(daily(user)).containsExactly(day("2026-03-11", 1, 0));
		assertThat(daily(newYork)).containsExactly(day("2026-03-10", 1, 0));
	}

	@Test
	void finishingTheSameLessonTogetherAdvancesOnce() throws Exception {
		int id = user.word("gatto", "kedi");
		finish(user, EntryKind.WORD, id);
		clock.advance(Duration.ofDays(1));
		String key = "lesson:" + UUID.randomUUID();

		List<Boolean> results = simultaneously(4, () -> finish(user, EntryKind.WORD, id, key));

		assertThat(results).containsExactlyInAnyOrder(true, false, false, false);
		assertThat(word(id)).containsEntry("review_stage", 1).containsEntry("next_review_date", "2026-03-14");
	}

	@Test
	void differentLessonsFinishedTogetherAdvanceADueReviewOnce() throws Exception {
		int id = user.word("gatto", "kedi");
		finish(user, EntryKind.WORD, id);
		clock.advance(Duration.ofDays(1));

		List<Boolean> results = simultaneously(4, () -> finish(user, EntryKind.WORD, id));

		assertThat(results).containsOnly(true);
		assertThat(word(id)).containsEntry("review_stage", 1);
		assertThat(daily(user)).containsExactly(day("2026-03-10", 1, 0), day("2026-03-11", 0, 1));
	}

	@Test
	void startingOverLearnsAgainButKeepsTheFirstTime() throws Exception {
		int id = user.word("gatto", "kedi");
		finish(user, EntryKind.WORD, id);
		clock.advance(Duration.ofDays(2));
		user.put("/words/" + id + "/status", "{\"status\": \"new\"}");

		finish(user, EntryKind.WORD, id);

		assertThat(word(id)).containsEntry("review_stage", 0)
			.containsEntry("next_review_date", "2026-03-13")
			.containsEntry("learned_at", "2026-03-10T20:30:00Z");
		assertThat(daily(user)).containsExactly(day("2026-03-10", 1, 0), day("2026-03-11", 0, 0),
				day("2026-03-12", 1, 0));
	}

	@Test
	void dayDetailListsEntriesAndStillCountsDeletedOnes() throws Exception {
		int word = user.word("gatto", "kedi", "\"level\": \"A1\", \"part_of_speech\": \"noun\"");
		int deleted = user.word("cane", "köpek");
		int topic = topic(user, "Articoli", "Tanımlıklar");
		finish(user, EntryKind.WORD, word);
		finish(user, EntryKind.WORD, deleted);
		clock.advance(Duration.ofMinutes(5));
		finish(user, EntryKind.TOPIC, topic);
		user.delete("/words/" + deleted);

		// A new word with the same text must not inherit the deleted one's history.
		user.word("cane", "köpek");

		var detail = user.get("/stats/days/2026-03-10");
		assertThat(this.<Integer>json(detail, "$.learned.total")).isEqualTo(3);
		Map<String, Object> studiedTopic = new HashMap<>(Map.of("kind", "topic", "id", topic, "name", "Articoli", "detail",
				"Tanımlıklar", "level", "B1", "studied_at", "2026-03-10T20:35:00Z"));
		studiedTopic.put("part_of_speech", null);
		assertThat(this.<List<Map<String, Object>>>json(detail, "$.learned.entries")).containsExactly(
				Map.of("kind", "word", "id", word, "name", "gatto", "detail", "kedi", "part_of_speech", "noun",
						"level", "A1", "studied_at", "2026-03-10T20:30:00Z"),
				studiedTopic);
		assertThat(this.<Integer>json(detail, "$.reviewed.total")).isZero();
		assertThat(daily(user)).containsExactly(day("2026-03-10", 3, 0));
		assertThat(this.<Integer>json(user.get("/stats/days/2026-03-09"), "$.learned.total")).isZero();
		assertError(user.get("/stats/days/today"), 400, "bad_request");
	}

	@Test
	void dailyCountsAreEmptyButPresentWithoutStudy() throws Exception {
		assertThat(daily(user)).containsExactly(day("2026-03-10", 0, 0));
	}

	@Test
	void agendaShowsDueReviewsAndOpenLearning() throws Exception {
		int late = user.word("zio", "amca", "\"level\": \"A2\"");
		finish(user, EntryKind.WORD, late);
		clock.advance(Duration.ofDays(1));
		int later = user.word("arte", "sanat");
		finish(user, EntryKind.WORD, later);
		finish(user, EntryKind.TOPIC, topic(user, "Verbi", "Fiiller"));
		int learning = user.word("casa", "ev");
		user.put("/words/" + learning + "/status", "{\"status\": \"learning\"}");
		user.word("nuovo", "yeni");

		var today = user.get("/agenda");
		assertThat(this.<Map<String, Object>>json(today, "$")).containsEntry("day", "2026-03-11")
			.containsEntry("topic_review", nothing())
			.containsEntry("topic_learning", nothing());
		assertThat(this.<Integer>json(today, "$.word_review.total")).isEqualTo(1);
		assertThat(this.<Map<String, Object>>json(today, "$.word_review.first")).isEqualTo(Map.of("id", late, "name",
				"zio", "detail", "amca", "level", "A2", "next_review_date", "2026-03-11"));
		assertThat(this.<Integer>json(today, "$.word_learning.first.id")).isEqualTo(learning);

		clock.advance(Duration.ofDays(1));
		var tomorrow = user.get("/agenda");
		assertThat(this.<Integer>json(tomorrow, "$.word_review.total")).isEqualTo(2);
		assertThat(this.<Integer>json(tomorrow, "$.word_review.first.id")).isEqualTo(late);
		assertThat(this.<String>json(tomorrow, "$.topic_review.first.detail")).isEqualTo("Fiiller");
		assertThat(user.terms("due=true")).containsExactly("zio", "arte");
		assertThat(this.<List<String>>json(user.get("/topics?due=true"), "$.items[*].title")).containsExactly("Verbi");
	}

	@Test
	void anotherUsersAgendaStatsAndEntriesAreNotFound() throws Exception {
		int id = user.word("gatto", "kedi");
		var stranger = client("UTC");

		for (String path : List.of("/agenda", "/stats/daily", "/stats/days/2026-03-10")) {
			assertError(stranger.browser.get(user.notebook + path), 404, "notebook_not_found");
		}
		assertThatThrownBy(() -> finish(stranger, EntryKind.WORD, id))
			.hasMessage("Word not found");
		assertThat(word(id)).containsEntry("learning_status", "new");
		assertThat(daily(stranger)).containsExactly(day("2026-03-10", 0, 0));
	}

	private EntryClient client(String timeZone) throws Exception {
		return EntryClient.withNewNotebook(BrowserClient.withNewUser(port, timeZone), "it");
	}

	private boolean finish(EntryClient client, EntryKind kind, int id) throws Exception {
		return finish(client, kind, id, "lesson:" + UUID.randomUUID());
	}

	private boolean finish(EntryClient client, EntryKind kind, int id, String key) throws Exception {
		long userId = this.<Integer>json(client.browser.get("/api/auth/me"), "$.id");
		long notebookId = Long.parseLong(client.notebook.substring(client.notebook.lastIndexOf('/') + 1));
		return completion.finish(userId, new FinishedLesson(key, notebookId, kind, (long) id, 0, 0, 5, 5));
	}

	private int topic(EntryClient client, String title, String description) throws Exception {
		return json(client.post("/topics", "{\"title\": \"%s\", \"description\": \"%s\", \"level\": \"B1\", \"label_ids\": []}"
			.formatted(title, description)), "$.id");
	}

	private Map<String, Object> word(int id) throws Exception {
		return json(user.get("/words/" + id), "$");
	}

	private List<Map<String, Object>> daily(EntryClient client) throws Exception {
		return json(client.get("/stats/daily"), "$");
	}

	private static Map<String, Object> day(String day, int learned, int reviewed) {
		return Map.of("day", day, "learned", learned, "reviewed", reviewed, "practiced", 0);
	}

	private static Map<String, Object> nothing() {
		var group = new HashMap<String, Object>();
		group.put("total", 0);
		group.put("first", null);
		return group;
	}

	private <T> T json(HttpResponse<String> response, String path) {
		return ApiAssertions.read(response, path);
	}

	private static <T> List<T> simultaneously(int attempts, Callable<T> attempt) throws Exception {
		var barrier = new CyclicBarrier(attempts);
		Callable<T> together = () -> {
			barrier.await();
			return attempt.call();
		};
		List<T> results = new ArrayList<>();
		try (var executor = Executors.newFixedThreadPool(attempts)) {
			for (var result : executor.invokeAll(Collections.nCopies(attempts, together))) {
				results.add(result.get());
			}
		}
		return results;
	}

}
