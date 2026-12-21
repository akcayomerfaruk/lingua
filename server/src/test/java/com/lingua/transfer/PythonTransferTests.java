package com.lingua.transfer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.lingua.ApiAssertions;
import com.lingua.BrowserClient;
import com.lingua.TestcontainersConfiguration;
import com.lingua.ai.FakeAi;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.init.ScriptUtils;

import tools.jackson.databind.json.JsonMapper;

/** Transfers a small SQLite file and looks at the result the way the browser app does. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "lingua.notebooks.cleanup-cron=-")
@Import({ TestcontainersConfiguration.class, FakeAi.class, PythonTransfer.class })
class PythonTransferTests {

	@LocalServerPort
	int port;

	@Autowired
	PythonTransfer transfer;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	FakeAi ai;

	@TempDir
	Path folder;

	Path file;

	BrowserClient browser;

	String email;

	@BeforeEach
	void prepare() throws Exception {
		// Event keys are unique across all accounts, and every test transfers the same file.
		jdbc.sql("delete from notebooks").update();
		file = folder.resolve("lingua.db");
		try (Connection connection = open()) {
			ScriptUtils.executeSqlScript(connection,
					new EncodedResource(new ClassPathResource("python-sample.sql"), "UTF-8"));
		}
		browser = BrowserClient.withNewUser(port, "Europe/Istanbul");
		email = ApiAssertions.read(browser.get("/api/auth/me"), "$.email");
	}

	@Test
	void copiedDataIsShownByTheApi() throws Exception {
		byte[] before = Files.readAllBytes(file);

		TransferReport report = transfer.run(file, email.toUpperCase(Locale.ROOT), false);

		assertThat(report).isEqualTo(new TransferReport(0, 2, 2, 2, 2, 1, 4, 4, 0, 0, List.of(), 5, 2, 6, 2, 2, List.of("across")));
		assertThat(Files.readAllBytes(file)).as("the source is never written").isEqualTo(before);

		assertThat(this.<List<String>>json("/api/notebooks", "$[*].target_language.code")).containsExactly("it", "en");
		assertThat(this.<List<String>>json("/api/notebooks", "$[0].helper_languages[*].code")).containsExactly("de",
				"en");

		String words = notebook(0) + "/words";
		int id = json(words, "$.items[0].id");
		assertThat(this.<Map<String, Object>>json(words + "/" + id, "$")).containsEntry("term", "gatto")
			.containsEntry("phonetic", "ˈɡatto")
			.containsEntry("part_of_speech", "noun")
			.containsEntry("meanings", Map.of("tr", "kedi", "en", "cat"))
			.containsEntry("learning_status", "reviewing")
			.containsEntry("review_stage", 2)
			.containsEntry("next_review_date", "2026-07-10")
			.containsEntry("learned_at", "2026-07-06T21:41:52.304136Z");
		assertThat(this.<List<String>>json(words + "/" + id, "$.labels[*].name")).containsExactly("Hayvan");
		assertThat(this.<List<String>>json(notebook(0) + "/topics", "$.items[*].title")).containsExactly("Articoli");
		assertThat(this.<List<String>>json(notebook(1) + "/words", "$.items[*].term")).containsExactly("across");
	}

	@Test
	void historyKeepsItsDaysAndDoesNotGuessOldWords() throws Exception {
		transfer.run(file, email, false);

		List<Map<String, Object>> days = json(notebook(0) + "/stats/daily", "$");
		// Two old reviews of one word count once; the review with a known word counts beside them.
		assertThat(days.getFirst()).containsEntry("day", "2026-07-07").containsEntry("learned", 1).containsEntry("reviewed", 2);
		Map<String, Object> day = json(notebook(0) + "/stats/days/2026-07-07", "$.reviewed");
		assertThat(day).containsEntry("total", 2);
		assertThat(this.<List<String>>json(notebook(0) + "/stats/days/2026-07-07", "$.reviewed.entries[*].name"))
			.containsExactly("gatto");
	}

	@Test
	void keptWritingsAndChatsAreCopied() throws Exception {
		transfer.run(file, email, false);

		String history = notebook(0) + "/practice/history-page?mode=";
		assertThat(this.<List<String>>json(history + "writing", "$.items[*].title")).containsExactly("Il mio animale");
		int writing = json(history + "writing", "$.items[0].id");
		String opened = notebook(0) + "/practice/" + writing;
		assertThat(this.<String>json(opened, "$.state.draft")).isEqualTo("Il mio gatto è nero.");
		assertThat(this.<String>json(opened, "$.state.assignment.prompt")).isEqualTo("Hayvanını anlat.");
		assertThat(this.<String>json(opened, "$.state.versions[0].feedback.task_status")).isEqualTo("complete");
		assertThat(this.<String>json(opened, "$.created_at")).isEqualTo("2026-07-07T19:00:00.500Z");

		int old = json(history + "chat", "$.items[0].id");
		assertThat(this.<List<String>>json(notebook(0) + "/practice/" + old, "$.state.messages[*].id"))
			.containsExactly("legacy-0", "legacy-1");
		int analysed = json(notebook(1) + "/practice/history-page?mode=chat", "$.items[0].id");
		assertThat(this.<Boolean>json(notebook(1) + "/practice/" + analysed, "$.state.feedback_stale"))
			.as("the analysis still fits the conversation").isFalse();
	}

	@Test
	void keptLiveConversationsKeepCorrectionsAndTheirAnalysis() throws Exception {
		transfer.run(file, email, false);

		String history = notebook(0) + "/practice/history-page?mode=speaking";
		assertThat(this.<List<String>>json(history, "$.items[*].title")).containsExactly("Il mare");
		assertThat(this.<Integer>json(history, "$.items[0].speaking_duration_ms")).isEqualTo(4200);
		String opened = notebook(0) + "/practice/" + this.<Integer>json(history, "$.items[0].id");
		assertThat(this.<String>json(opened, "$.state.messages[1].original_text")).isEqualTo("Bene, vado al male.");
		assertThat(this.<String>json(opened, "$.state.messages[2].transcript_status")).isEqualTo("partial");
		assertThat(this.<Boolean>json(opened, "$.state.feedback_stale")).as("the analysis still fits").isFalse();
		assertThat(this.<List<String>>json(notebook(0) + "/stats/days/2026-07-08", "$.practice_modes"))
			.containsExactly("speaking");
	}

	@Test
	void listeningsKeepTheirAudioAndAnswers() throws Exception {
		transfer.run(file, email, false);

		String history = notebook(0) + "/listening/history-page";
		assertThat(this.<List<String>>json(history, "$.items[*].title")).as("only what can be played")
			.containsExactly("Aperto", "Il gatto parla");
		assertThat(this.<List<String>>json(history, "$.items[*].status")).as("all checked, though never marked")
			.containsExactly("active", "completed");
		assertThat(this.<Integer>json(history, "$.items[1].correct")).isEqualTo(1);
		String checked = notebook(0) + "/listening/" + this.<Integer>json(history, "$.items[1].id");
		assertThat(this.<String>json(checked, "$.state.material.questions[1].explanation")).isEqualTo("Metinde var");
		assertThat(this.<Double>json(checked, "$.state.audio_position")).isEqualTo(25.814851);
		assertThat(browser.getBytes(checked + "/audio").body()).hasSize(92);

		String open = notebook(0) + "/listening/" + this.<Integer>json(history, "$.items[0].id");
		assertThat(browser.get(open).body()).doesNotContain("Metinde var");
		var answered = browser.post(open + "/actions",
				"{\"revision\": 2, \"action\": \"listening_answer\", \"question_index\": 0, \"option_index\": 0}");
		assertThat(answered.statusCode()).as(answered.body()).isEqualTo(200);
		assertThat(answered.body()).contains("Metinde var");
	}

	@Test
	void soundPracticeKeepsItsReferenceAndRecordings() throws Exception {
		transfer.run(file, email, false);

		String history = notebook(0) + "/practice/history-page?mode=";
		String shadowing = notebook(0) + "/practice/" + this.<Integer>json(history + "shadowing", "$.items[0].id");
		assertThat(this.<List<String>>json(shadowing, "$.state.sound_ready")).containsExactlyInAnyOrder("all", "part-0");
		assertThat(this.<List<String>>json(shadowing, "$.state.sound.segments[*].text"))
			.containsExactly("Il gatto dorme.", "Poi mangia.");
		assertThat(browser.getBytes(shadowing + "/audio?segment=all").body()).hasSize(92);

		String pronunciation = notebook(0) + "/practice/" + this.<Integer>json(history + "pronunciation", "$.items[0].id");
		assertThat(this.<List<String>>json(pronunciation + "/recordings", "$[*].segment")).containsExactly("all", "all");
		assertThat(this.<String>json(pronunciation + "/recordings", "$[0].analysis.summary")).isEqualTo("İyi");
		var oldest = browser.getBytes(pronunciation + "/recordings/" + this.<Integer>json(pronunciation + "/recordings", "$[1].id"));
		assertThat(oldest.headers().firstValue("Content-Type")).hasValue("audio/webm;codecs=opus");
		assertThat(oldest.body()).containsExactly(0x1a, 0x45, 0xdf, 0xa3);
	}

	@Test
	void readingsKeepTheirAnswersAndFinishedOnesCountAsPractice() throws Exception {
		transfer.run(file, email, false);

		String history = notebook(0) + "/reading/history";
		assertThat(this.<List<String>>json(history, "$.items[*].title")).containsExactly("Il gatto", "Vecchio");
		String checked = history + "/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
		assertThat(this.<String>json(checked, "$.questions[0].question")).isEqualTo("Com'è il gatto?");
		assertThat(this.<List<Boolean>>json(checked, "$.results[*].correct")).containsExactly(true, false);
		assertThat(this.<String>json(checked, "$.finished_at")).isEqualTo("2026-07-07T19:30:00.123456Z");
		assertThat(this.<List<Boolean>>json(history + "/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "$.results[*].correct"))
			.as("graded all at once in the Python version").containsExactly(true);
		assertThat(this.<Integer>json(notebook(0) + "/stats/daily", "$[0].practiced")).isEqualTo(3);
		assertThat(this.<List<String>>json(notebook(0) + "/stats/days/2026-07-07", "$.practice_modes"))
			.containsExactlyInAnyOrder("reading", "writing", "listening");

		String open = notebook(1) + "/reading/history/cccccccc-cccc-4ccc-8ccc-cccccccccccc";
		assertThat(this.<List<Object>>json(open, "$.results")).isEmpty();
		var answered = browser.post(open + "/answer", "{\"index\": 0, \"option\": 0}");
		assertThat(answered.statusCode()).as(answered.body()).isEqualTo(200);
		var unselected = browser.post(notebook(1) + "/reading/history/dddddddd-dddd-4ddd-8ddd-dddddddddddd/answer",
				"{\"index\": 0, \"option\": 1}");
		assertThat(unselected.statusCode()).as(unselected.body()).isEqualTo(200);
		assertThat(this.<List<String>>json(notebook(1) + "/reading/history", "$.items[*].title"))
			.containsExactly("Open", "No selections", "No questions");
		List<Integer> practiced = json(notebook(1) + "/stats/daily", "$[*].practiced");
		assertThat(practiced.stream().mapToInt(Integer::intValue).sum()).as("finished in Java").isEqualTo(2);
	}

	@Test
	void newestUsableLessonOpensWithoutTheAi() throws Exception {
		addLesson(1, "Old", "kedi", "{\"practice_pending\": false}", "2026-07-01 08:00:00");
		addLesson(2, "New", "kedi", "{\"practice_pending\": false}", "2026-07-02 08:00:00");
		addLesson(3, "Edited", "köpek", "{\"practice_pending\": false}", "2026-07-03 08:00:00");

		TransferReport report = transfer.run(file, email, false);

		assertThat(report.lessons()).isEqualTo(1);
		assertThat(report.skippedLessons()).containsExactly("Lesson 3: its word or topic was edited afterwards",
				"Lesson 1: a newer lesson of the same word or topic was taken");
		int word = json(notebook(0) + "/words", "$.items[0].id");
		var opened = browser.post(notebook(0) + "/lessons", "{\"word_id\": " + word + ", \"new_attempt\": false}");
		assertThat(opened.statusCode()).as(opened.body()).isEqualTo(200);
		assertThat(ApiAssertions.<Map<String, Object>>read(opened, "$.teaching")).containsEntry("overview", "New")
			.containsEntry("usage_note", "Note")
			.containsEntry("common_mistake", "Mistake");
		assertThat(ApiAssertions.<List<Object>>read(opened, "$.examples")).hasSize(6);
		assertThat(ApiAssertions.<Boolean>read(opened, "$.exercises_ready")).isTrue();
		assertThat(ai.operations()).isEmpty();
		assertThat(jdbc.sql("select exercises #>> '{write,0,accepted}' from lessons").query(String.class).single())
			.as("the sentence itself is not repeated")
			.isEqualTo("[\"Other write 0\"]");
	}

	@Test
	void questionsThatWereAlreadySeenAreWrittenAnew() throws Exception {
		addLesson(1, "Seen", "kedi", "{\"correct\": [2, 0]}", "2026-07-01 08:00:00");

		transfer.run(file, email, false);

		assertThat(jdbc.sql("select exercises_ready from lessons").query(Boolean.class).single()).isFalse();
		assertThat(jdbc.sql("select jsonb_array_length(used_sentences) from lessons").query(Integer.class).single())
			.isEqualTo(11);
	}

	@Test
	void existingNotebooksAreReplacedOnlyOnRequest() throws Exception {
		transfer.run(file, email, false);
		execute("update words set term = 'micio' where id = 25");

		assertThatThrownBy(() -> transfer.run(file, email, false)).hasMessageContaining("already has 2 notebook(s)");
		assertThat(terms()).containsExactly("gatto");

		assertThat(transfer.run(file, email, true).replacedNotebooks()).isEqualTo(2);
		assertThat(terms()).containsExactly("micio");
	}

	@Test
	void failureLeavesTheAccountAsItWas() throws Exception {
		transfer.run(file, email, false);
		// Accepted by SQLite, refused by PostgreSQL after the notebooks were already replaced.
		execute("update words set part_of_speech = 'unknown' where id = 26");

		assertThatThrownBy(() -> transfer.run(file, email, true)).isInstanceOf(RuntimeException.class);

		assertThat(terms()).containsExactly("gatto");
	}

	@Test
	void recordWithoutNotebookStopsTheTransfer() throws Exception {
		// SQLite did not always enforce foreign keys: this record belongs to no notebook.
		execute("insert into study_activities values (9, 'lost', 99, 'word', 'learn', 1, 'legacy:x', 0, 0, 0, 0, "
				+ "'2026-07-07 07:00:00')");

		assertThatThrownBy(() -> transfer.run(file, email, false)).isInstanceOf(RuntimeException.class);

		assertThat(this.<List<Object>>json("/api/notebooks", "$")).isEmpty();
	}

	@Test
	void refusesWhatItCannotTransfer() throws Exception {
		assertThatThrownBy(() -> transfer.run(file, "nobody@example.com", false))
			.hasMessageContaining("No account with this email");
		assertThatThrownBy(() -> transfer.run(folder.resolve("missing.db"), email, false))
			.hasMessageContaining("No such file");
		execute("insert into course_deletions values ('t', 9, '2026-07-07 07:00:00', null)");
		assertThatThrownBy(() -> transfer.run(file, email, false)).hasMessageContaining("waiting to be deleted");
	}

	private String notebook(int position) throws Exception {
		return "/api/notebooks/" + this.<Integer>json("/api/notebooks", "$[" + position + "].id");
	}

	private List<String> terms() throws Exception {
		return json(notebook(0) + "/words", "$.items[*].term");
	}

	private <T> T json(String path, String expression) throws Exception {
		var response = browser.get(path);
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		return ApiAssertions.read(response, expression);
	}

	private Connection open() throws Exception {
		return DriverManager.getConnection("jdbc:sqlite:" + file);
	}

	private void execute(String sql, Object... values) throws Exception {
		try (Connection connection = open(); var statement = connection.prepareStatement(sql)) {
			for (int i = 0; i < values.length; i++) {
				statement.setObject(i + 1, values[i]);
			}
			statement.executeUpdate();
		}
	}

	/** {@code run} is the state of the current run, without its questions. */
	private void addLesson(int id, String overview, String meaning, String run, String updatedAt) throws Exception {
		JsonMapper mapper = JsonMapper.builder().build();
		Map<String, Object> state = new HashMap<>(mapper.readValue(run, Map.class));
		state.put("queues", List.of(exercises("arrange"), exercises("write")));
		List<Object> examples = new ArrayList<>();
		for (int i = 0; i < 6; i++) {
			examples.add(Map.of("sentence", "Example " + i, "translation", "Örnek " + i, "collocation", "il gatto"));
		}
		Map<String, Object> teaching = Map.of("overview", overview, "patterns",
				List.of(Map.of("form", "il gatto", "explanation", "Tekil")), "usage_note", "Note", "common_mistake",
				"Mistake");
		Map<String, Object> content = Map.of("version", 2, "term", "gatto", "saved_meaning", meaning, "part_of_speech",
				"noun", "level", "A1", "teaching", teaching, "examples", examples, "run", state, "exercise_history",
				List.of("Earlier sentence"));
		execute("insert into context_lessons values (?, 9, 25, null, ?, ?, ?)", id, mapper.writeValueAsString(content),
				updatedAt, updatedAt);
	}

	private static List<Object> exercises(String kind) {
		List<Object> exercises = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			String sentence = "Sentence " + kind + " " + i;
			exercises.add(Map.of("sentence", sentence, "translation", "Cümle " + i, "hint", "", "accepted",
					List.of(sentence, "Other " + kind + " " + i), "quality_policy", 3));
		}
		return exercises;
	}

}
