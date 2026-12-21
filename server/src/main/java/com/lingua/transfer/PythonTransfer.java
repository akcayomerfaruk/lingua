package com.lingua.transfer;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Types;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import com.lingua.common.WavAudio;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.sqlite.SQLiteConfig;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Copies one SQLite file of the Python version into one account. The file is opened read-only, and
 * everything is written in a single transaction: the account gets all of it or stays as it was.
 */
class PythonTransfer {

	/** The Python version counted days by the clock of the computer it ran on. */
	private static final ZoneId SOURCE_ZONE = ZoneId.of("Europe/Istanbul");

	/** Only what the learner chose to keep; the content of an unfinished session was never stored. */
	static final String KEPT_SESSION = "mode in ('writing', 'chat', 'speaking', 'shadowing', 'pronunciation') and status = 'completed' "
			+ "and json_extract(state, '$.saved_to_history') = 1";

	/** Listenings are kept without asking; one without sound or questions was never shown. */
	static final String READY_LISTENING = "mode = 'listening' and audio is not null "
			+ "and json_array_length(state, '$.material.questions') > 0";

	static final String PRACTICE_MODES = "('reading', 'listening', 'writing', 'chat', 'speaking', "
			+ "'shadowing', 'pronunciation')";

	static final String REFERENCE_AUDIO = "select id as session, 'all' as segment, audio from practice_sessions "
			+ "where audio is not null and " + KEPT_SESSION + " union all select session_id, segment, audio "
			+ "from sound_references where session_id in (select id from practice_sessions where " + KEPT_SESSION + ")";

	private static final String FRESH_ATTEMPT = """
			{"stage": "learn", "arranged": 0, "written": 0, "mistakes": 0, "hints": 0, "reveals": 0,
			 "recallCorrect": 0, "recallAttempts": 0, "repeated": false, "question": null}""";

	private final JdbcClient target;

	private final TransactionTemplate transaction;

	private final JsonMapper json = JsonMapper.builder().build();

	PythonTransfer(JdbcClient target, PlatformTransactionManager transactions) {
		this.target = target;
		this.transaction = new TransactionTemplate(transactions);
	}

	TransferReport run(Path file, String email, boolean replace) {
		if (!Files.isRegularFile(file)) {
			throw new IllegalArgumentException("No such file: " + file);
		}
		var config = new SQLiteConfig();
		config.setReadOnly(true);
		try (Connection connection = config.createConnection("jdbc:sqlite:" + file.toAbsolutePath())) {
			// One read transaction, so a running Python version cannot change the data in between.
			connection.setAutoCommit(false);
			JdbcClient source = JdbcClient.create(new SingleConnectionDataSource(connection, true));
			return transaction.execute(status -> new Run(source, findAccount(email)).copy(replace));
		}
		catch (SQLException ex) {
			throw new IllegalStateException("Could not read " + file, ex);
		}
	}

	/** Locks the account, so two transfers into it cannot overlap. */
	private long findAccount(String email) {
		return target.sql("select id from users where email = :email for update")
			.param("email", email.toLowerCase(Locale.ROOT))
			.query(Long.class)
			.optional()
			.orElseThrow(() -> new IllegalStateException("No account with this email. Register in the app first."));
	}

	/** One transfer. The maps lead from the ids in the source to the new ones. */
	private final class Run {

		private final JdbcClient source;

		private final long userId;

		private final Map<Long, Long> notebooks = new HashMap<>();

		private final Map<Long, Long> labels = new HashMap<>();

		private final Map<Long, Long> words = new HashMap<>();

		private final Map<Long, Long> topics = new HashMap<>();

		private final Map<Long, Long> sessions = new HashMap<>();

		Run(JdbcClient source, long userId) {
			this.source = source;
			this.userId = userId;
		}

		TransferReport copy(boolean replace) {
			if (count("select count(*) from course_deletions where restored_at is null") > 0) {
				throw new IllegalStateException("A notebook is waiting to be deleted in the Python version. "
						+ "Start that version once, so that the deletion is finished.");
			}
			int replaced = clearAccount(replace);
			copyNotebooks();
			copyLabels();
			copyWords();
			int meanings = copyMeanings();
			copyTopics();
			copyAssignedLabels("word_labels", "word_id", words);
			copyAssignedLabels("topic_labels", "topic_id", topics);
			int studies = copyStudies();
			int practices = copyPractices();
			List<String> skippedLessons = new ArrayList<>();
			int lessons = copyLessons(skippedLessons);
			int readings = copyReadings();
			copySessions();
			copyReferenceAudio();
			int recordings = copyRecordings();
			int listenings = copyListenings();
			new TransferCheck(source, target, userId).run();
			return new TransferReport(replaced, notebooks.size(), labels.size(), words.size(), meanings, topics.size(),
					studies, practices, count("select count(*) from study_activities where kind not in ('word', 'topic') "
							+ "and not (kind = 'practice' and mode in " + PRACTICE_MODES + ")"),
					lessons, skippedLessons, readings, listenings, sessions.size(), recordings,
					count("select count(*) from practice_sessions") - sessions.size() - listenings,
					wordsWithoutMeaning());
		}

		private int count(String sql) {
			return source.sql(sql).query(Integer.class).single();
		}

		private int clearAccount(boolean replace) {
			int existing = target.sql("select count(*) from notebooks where user_id = :userId")
				.param("userId", userId)
				.query(Integer.class)
				.single();
			if (existing > 0 && !replace) {
				throw new IllegalStateException("The account already has " + existing
						+ " notebook(s). Nothing was changed. --replace=true deletes them and everything in them first.");
			}
			// Everything else belongs to a notebook and goes with it.
			return target.sql("delete from notebooks where user_id = :userId").param("userId", userId).update();
		}

		private void copyNotebooks() {
			Map<Long, List<String>> helpers = new HashMap<>();
			source.sql("""
					select h.course_id, l.code from course_helpers h join languages l on l.id = h.language_id
					order by h.course_id, h.position""")
				.query((rs, row) -> helpers.computeIfAbsent(rs.getLong("course_id"), id -> new ArrayList<>())
					.add(rs.getString("code")))
				.list();
			source.sql("""
					select c.id, t.code as target, n.code as native, c.color, c.created_at
					from courses c join languages t on t.id = c.target_language_id
					join languages n on n.id = c.native_language_id order by c.order_index, c.id""").query((rs, row) -> {
				List<String> codes = helpers.getOrDefault(rs.getLong("id"), List.of());
				Map<String, Object> values = new LinkedHashMap<>();
				values.put("user_id", userId);
				values.put("target_language", rs.getString("target"));
				values.put("native_language", rs.getString("native"));
				values.put("helper_key", codes.stream().sorted().collect(Collectors.joining(",")));
				values.put("color", upper(rs.getString("color")));
				values.put("position", row);
				values.put("created_at", utc(rs.getString("created_at")));
				long id = insert("notebooks", values);
				for (int i = 0; i < codes.size(); i++) {
					target.sql("insert into notebook_helper_languages (notebook_id, position, language_code) values (?, ?, ?)")
						.params(id, i, codes.get(i))
						.update();
				}
				notebooks.put(rs.getLong("id"), id);
				return id;
			}).list();
		}

		private void copyLabels() {
			source.sql("""
					select id, course_id, scope, name, lower(color) as color, created_at,
					       row_number() over (partition by course_id, scope order by order_index, id) - 1 as position
					from labels order by id""").query((rs, row) -> {
				Map<String, Object> values = new LinkedHashMap<>();
				values.put("notebook_id", notebooks.get(rs.getLong("course_id")));
				values.put("scope", upper(rs.getString("scope")));
				values.put("name", rs.getString("name"));
				values.put("color", rs.getString("color"));
				values.put("position", rs.getInt("position"));
				values.put("created_at", utc(rs.getString("created_at")));
				long id = insert("labels", values);
				labels.put(rs.getLong("id"), id);
				return id;
			}).list();
		}

		private void copyWords() {
			source.sql("select * from words order by id").query((rs, row) -> {
				Map<String, Object> values = new LinkedHashMap<>();
				values.put("uid", UUID.fromString(rs.getString("uid")));
				values.put("notebook_id", notebooks.get(rs.getLong("course_id")));
				for (String column : List.of("term", "phonetic", "phonetic_native", "pronunciation_note_native", "level",
						"definition_target", "example_sentence", "example_translation", "synonyms", "antonyms",
						"word_family")) {
					values.put(column, rs.getString(column));
				}
				values.put("lexical_kind", upper(rs.getString("lexical_kind")));
				values.put("part_of_speech", upper(rs.getString("part_of_speech")));
				values.put("learning_status", upper(rs.getString("learning_status")));
				values.put("review_stage", rs.getInt("review_stage"));
				values.put("next_review_date", date(rs.getString("next_review_date")));
				values.put("learned_at", utc(rs.getString("learned_at")));
				values.put("created_at", utc(rs.getString("created_at")));
				values.put("updated_at", utc(rs.getString("updated_at")));
				values.put("version", 0);
				long id = insert("words", values);
				words.put(rs.getLong("id"), id);
				return id;
			}).list();
		}

		private int copyMeanings() {
			return source.sql("""
					select m.word_id, l.code, m.value from word_meanings m join languages l on l.id = m.language_id""")
				.query((rs, row) -> target
					.sql("insert into word_meanings (word_id, language_code, value) values (?, ?, ?)")
					.params(words.get(rs.getLong("word_id")), rs.getString("code"), rs.getString("value"))
					.update())
				.list()
				.size();
		}

		private void copyTopics() {
			source.sql("select * from topics order by id").query((rs, row) -> {
				Map<String, Object> values = new LinkedHashMap<>();
				values.put("uid", UUID.fromString(rs.getString("uid")));
				values.put("notebook_id", notebooks.get(rs.getLong("course_id")));
				values.put("title", rs.getString("title"));
				values.put("description", rs.getString("description"));
				values.put("level", rs.getString("level"));
				values.put("learning_status", upper(rs.getString("status")));
				values.put("review_stage", rs.getInt("review_stage"));
				values.put("next_review_date", date(rs.getString("next_review_date")));
				values.put("learned_at", utc(rs.getString("learned_at")));
				values.put("created_at", utc(rs.getString("created_at")));
				// Python never recorded when a topic was changed.
				values.put("updated_at", utc(rs.getString("created_at")));
				values.put("version", 0);
				long id = insert("topics", values);
				topics.put(rs.getLong("id"), id);
				return id;
			}).list();
		}

		private void copyAssignedLabels(String table, String column, Map<Long, Long> entries) {
			source.sql("select " + column + ", label_id from " + table)
				.query((rs, row) -> target.sql("insert into " + table + " (" + column + ", label_id) values (?, ?)")
					.params(entries.get(rs.getLong(1)), labels.get(rs.getLong(2)))
					.update())
				.list();
		}

		private int copyStudies() {
			return source.sql("select * from study_activities where kind in ('word', 'topic') order by id")
				.query((rs, row) -> {
					OffsetDateTime occurredAt = utc(rs.getString("occurred_at"));
					Map<String, Object> values = new LinkedHashMap<>();
					values.put("event_key", rs.getString("event_key"));
					values.put("notebook_id", notebooks.get(rs.getLong("course_id")));
					values.put("entry_kind", upper(rs.getString("kind")));
					values.put("entry_uid", entryUid(rs.getString("entry_uid"), rs.getString("event_key")));
					values.put("mode", upper(rs.getString("mode")));
					values.put("hints", rs.getInt("hints"));
					values.put("mistakes", rs.getInt("mistakes"));
					// Unknown for the oldest records; getInt turns that into 0.
					values.put("recall_correct", rs.getInt("recall_correct"));
					values.put("recall_attempts", rs.getInt("recall_attempts"));
					values.put("study_day", LocalDate.ofInstant(occurredAt.toInstant(), SOURCE_ZONE));
					values.put("occurred_at", occurredAt);
					return insert("study_records", values);
				})
				.list()
				.size();
		}

		/** Practice in the areas this version has; the others were given up. */
		private int copyPractices() {
			return source
				.sql("select * from study_activities where kind = 'practice' and mode in " + PRACTICE_MODES
						+ " order by id")
				.query((rs, row) -> {
					OffsetDateTime occurredAt = utc(rs.getString("occurred_at"));
					Map<String, Object> values = new LinkedHashMap<>();
					values.put("event_key", rs.getString("event_key"));
					values.put("notebook_id", notebooks.get(rs.getLong("course_id")));
					values.put("mode", upper(rs.getString("mode")));
					values.put("study_day", LocalDate.ofInstant(occurredAt.toInstant(), SOURCE_ZONE));
					values.put("occurred_at", occurredAt);
					return insert("practice_records", values);
				})
				.list()
				.size();
		}

		/** Readings keep their questions, chosen and checked answers; the JSON is copied as it is. */
		private int copyReadings() {
			return source.sql("select * from reading_history order by course_id, finished_at, run_id")
				.query((rs, row) -> target.sql("""
						insert into readings (notebook_id, run_id, title, passage, level, word_count, questions,
						                      selections, checked_answers, correct_count, finished_at)
						values (:notebookId, :runId, :title, :passage, :level, :wordCount, cast(:questions as jsonb),
						        cast(:selections as jsonb), cast(:checked as jsonb), :correct, :finishedAt)""")
					.param("notebookId", notebooks.get(rs.getLong("course_id")))
					.param("runId", UUID.fromString(rs.getString("run_id")))
					.param("title", rs.getString("title"))
					.param("passage", rs.getString("passage"))
					.param("level", rs.getString("level"))
					.param("wordCount", rs.getInt("word_count"))
					.param("questions", rs.getString("questions"))
					.param("selections", rs.getString("selections"))
					.param("checked", rs.getString("checked_answers"))
					.param("correct", number(rs.getString("correct_count")))
					.param("finishedAt", utc(rs.getString("finished_at")))
					.update())
				.list()
				.size();
		}

		/**
		 * Old records name their word only as "legacy:...", because its number may have been reused.
		 * They are not tied to a word here either; the same name just has to give the same id.
		 */
		private static UUID entryUid(String uid, String eventKey) {
			if (uid != null && !uid.startsWith("legacy:")) {
				return UUID.fromString(uid);
			}
			String name = uid != null ? uid : "event:" + eventKey;
			return UUID.nameUUIDFromBytes(name.getBytes(StandardCharsets.UTF_8));
		}

		/** Copies the newest usable lesson of each word and topic. Progress inside it starts over. */
		private int copyLessons(List<String> skipped) {
			Map<Long, PythonLesson.Source> wordSources = lessonSources("""
					select w.id, w.term, m.value, w.part_of_speech, w.level from words w
					join courses c on c.id = w.course_id
					left join word_meanings m on m.word_id = w.id and m.language_id = c.native_language_id""");
			Map<Long, PythonLesson.Source> topicSources = lessonSources(
					"select id, title, description, null, level from topics");
			List<PythonLesson> lessons = source.sql("""
					select id, word_id, topic_id, content, created_at, updated_at from context_lessons
					order by replace(updated_at, 'T', ' ') desc, id desc""")
				.query((rs, row) -> new PythonLesson(rs.getLong("id"), number(rs.getString("word_id")),
						number(rs.getString("topic_id")), json.readTree(rs.getString("content")),
						rs.getString("created_at"), rs.getString("updated_at")))
				.list();
			Set<String> copied = new HashSet<>();
			for (PythonLesson lesson : lessons) {
				PythonLesson.Source entry = lesson.wordId() != null ? wordSources.get(lesson.wordId())
						: topicSources.get(lesson.topicId());
				String problem = lesson.problem(entry);
				if (problem == null && !copied.add("word " + lesson.wordId() + ", topic " + lesson.topicId())) {
					problem = "a newer lesson of the same word or topic was taken";
				}
				if (problem != null) {
					skipped.add("Lesson " + lesson.id() + ": " + problem);
					continue;
				}
				insertLesson(lesson, entry);
			}
			return copied.size();
		}

		private Map<Long, PythonLesson.Source> lessonSources(String sql) {
			Map<Long, PythonLesson.Source> result = new HashMap<>();
			source.sql(sql)
				.query((rs, row) -> result.put(rs.getLong(1),
						new PythonLesson.Source(rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5))))
				.list();
			return result;
		}

		private void insertLesson(PythonLesson lesson, PythonLesson.Source entry) {
			boolean word = lesson.wordId() != null;
			target.sql("""
					insert into lessons (notebook_id, word_id, topic_id, source, teaching, examples, exercises,
					                     used_sentences, attempt_id, exercises_ready, attempt, created_at, updated_at,
					                     version)
					select notebook_id, %s, cast(:source as jsonb), cast(:teaching as jsonb), cast(:examples as jsonb),
					       cast(:exercises as jsonb), cast(:used as jsonb), :attemptId, :ready, cast(:attempt as jsonb),
					       :createdAt, :updatedAt, 0
					from %s where id = :entryId""".formatted(word ? "id, null" : "null, id", word ? "words" : "topics"))
				.param("source", json.writeValueAsString(entry))
				.param("teaching", json.writeValueAsString(lesson.teaching()))
				.param("examples", json.writeValueAsString(lesson.examples()))
				.param("exercises", json.writeValueAsString(lesson.exercises()))
				.param("used", json.writeValueAsString(lesson.usedSentences()))
				.param("attemptId", UUID.randomUUID())
				.param("ready", lesson.exercisesReady())
				.param("attempt", FRESH_ATTEMPT)
				.param("createdAt", utc(lesson.createdAt()))
				.param("updatedAt", utc(lesson.updatedAt()))
				.param("entryId", word ? words.get(lesson.wordId()) : topics.get(lesson.topicId()))
				.update();
		}

		private List<String> wordsWithoutMeaning() {
			return target.sql("""
					select w.term from words w join notebooks b on b.id = w.notebook_id
					where b.user_id = :userId and not exists (select 1 from word_meanings m
					  where m.word_id = w.id and m.language_code = b.native_language)
					order by b.position, w.id""").param("userId", userId).query(String.class).list();
		}

		/** What was kept in the history; the content is copied as it is. */
		private void copySessions() {
			source.sql("select * from practice_sessions where " + KEPT_SESSION + " order by id")
				.query((rs, row) -> {
					JsonNode state = json.readTree(rs.getString("state"));
					long id = target.sql("""
							insert into practice_sessions (notebook_id, mode, status, kept, revision, state, title, excerpt,
							                               finished_at, created_at, updated_at, last_seen_at)
							values (:notebookId, :mode, 'COMPLETED', true, :revision, cast(:state as jsonb),
							        left(:title, 80), left(:excerpt, 220), :updatedAt, :createdAt, :updatedAt, :updatedAt)
							returning id""")
						.param("notebookId", notebooks.get(rs.getLong("course_id")))
						.param("mode", upper(rs.getString("mode")))
						.param("revision", rs.getInt("revision"))
						.param("state", rs.getString("state"))
						.param("title", state.path("history_title").asString(state.path("topic").asString("")))
						.param("excerpt", state.path("history_excerpt").asString(""))
						.param("createdAt", utc(rs.getString("created_at")))
						.param("updatedAt", utc(rs.getString("updated_at")))
						.query(Long.class)
						.single();
					return sessions.put(rs.getLong("id"), id);
				})
				.list();
		}

		/** The whole text's audio was stored with the session, that of single sentences apart from it. */
		private void copyReferenceAudio() {
			source.sql(REFERENCE_AUDIO + " order by session, segment")
				.query((rs, row) -> target
					.sql("insert into practice_audio (session_id, segment, audio) values (:id, :segment, :audio)")
					.param("id", sessions.get(rs.getLong("session")))
					.param("segment", rs.getString("segment"))
					.param("audio", rs.getBytes("audio"))
					.update())
				.list();
		}

		/** The oldest recordings have no details; they belong to the whole text. */
		private int copyRecordings() {
			return source
				.sql("select * from pronunciation_takes where session_id in (select id from practice_sessions where "
						+ KEPT_SESSION + ") order by id")
				.query((rs, row) -> {
					JsonNode details = json.readTree(rs.getString("details"));
					JsonNode analysis = details.path("analysis");
					return target.sql("""
							insert into practice_takes (session_id, client_id, segment, reference_id, media_type, audio,
							                            audio_hash, seconds, silent, analysis, created_at)
							values (:id, :clientId, :segment, :referenceId, :type, :audio,
							        encode(sha256(:audio), 'hex'), :seconds, :silent, cast(:analysis as jsonb), :createdAt)""")
						.param("id", sessions.get(rs.getLong("session_id")))
						.param("clientId", details.path("client_id").asString("python-" + rs.getLong("id")))
						.param("segment", details.path("segment").asString("all"))
						.param("referenceId", details.path("reference_id").asString(null), Types.VARCHAR)
						.param("type", rs.getString("mime"))
						.param("audio", rs.getBytes("audio"))
						.param("seconds", details.path("duration").isNumber() ? details.path("duration").asDouble() : null,
								Types.DOUBLE)
						.param("silent", details.path("silent").asBoolean(false))
						.param("analysis", analysis.isObject() ? analysis.toString() : null, Types.VARCHAR)
						.param("createdAt", utc(rs.getString("created_at")))
						.update();
				})
				.list()
				.size();
		}

		/** Listenings with their audio, answers and the place where they were left. */
		private int copyListenings() {
			return source.sql("select * from practice_sessions where " + READY_LISTENING + " order by id")
				.query((rs, row) -> {
					JsonNode state = json.readTree(rs.getString("state"));
					OffsetDateTime updatedAt = utc(rs.getString("updated_at"));
					// Some were never marked as finished, though every question was checked.
					JsonNode results = state.path("results");
					boolean finished = results.isArray() && !results.isEmpty();
					int correct = 0;
					for (JsonNode result : results) {
						correct += result.path("correct").asBoolean(false) ? 1 : 0;
					}
					byte[] audio = rs.getBytes("audio");
					Map<String, Object> values = new HashMap<>();
					values.put("notebookId", notebooks.get(rs.getLong("course_id")));
					values.put("revision", rs.getInt("revision"));
					values.put("state", rs.getString("state"));
					values.put("title", state.path("material").path("title").asString(""));
					values.put("correct", finished ? correct : null);
					values.put("finishedAt", finished ? updatedAt : null);
					values.put("createdAt", utc(rs.getString("created_at")));
					values.put("updatedAt", updatedAt);
					long id = target.sql("""
							insert into listenings (notebook_id, ready, revision, state, title, correct_count, finished_at,
							                        created_at, updated_at)
							values (:notebookId, true, :revision, cast(:state as jsonb), left(:title, 200), :correct,
							        cast(:finishedAt as timestamptz), :createdAt, :updatedAt) returning id""")
						.params(values)
						.query(Long.class)
						.single();
					return target.sql("insert into listening_audio (listening_id, audio, seconds) values (:id, :audio, :seconds)")
						.param("id", id)
						.param("audio", audio)
						.param("seconds", WavAudio.read(audio).seconds())
						.update();
				})
				.list()
				.size();
		}

		/** Table and column names come from this class only, never from the data. */
		private long insert(String table, Map<String, Object> values) {
			String columns = String.join(", ", values.keySet());
			String parameters = values.keySet().stream().map(name -> ":" + name).collect(Collectors.joining(", "));
			return target.sql("insert into " + table + " (" + columns + ") values (" + parameters + ") returning id")
				.params(values)
				.query(Long.class)
				.single();
		}

	}

	private static String upper(String value) {
		return value == null ? null : value.toUpperCase(Locale.ROOT);
	}

	private static Long number(String value) {
		return value == null ? null : Long.valueOf(value);
	}

	private static LocalDate date(String value) {
		return value == null ? null : LocalDate.parse(value);
	}

	/** SQLite holds UTC times as text without a zone, e.g. "2026-07-06 21:41:52.304136", in some rows with a "T". */
	private static OffsetDateTime utc(String value) {
		return value == null ? null : LocalDateTime.parse(value.replace(' ', 'T')).atOffset(ZoneOffset.UTC);
	}

}
