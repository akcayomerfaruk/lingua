package com.lingua.transfer;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HexFormat;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Reads everything back and compares it with the source. Each side is asked by its own SQL, so a
 * mistake in the copying code cannot hide itself. Runs before the commit. Times are compared to the
 * second; the source writes them with a space or, in some rows, with a "T" in the middle.
 */
final class TransferCheck {

	/** Notebooks have new ids, so both sides name them by their place in the list. */
	private static final String SOURCE_NOTEBOOK = """
			(select count(*) from courses o where (o.order_index, o.id) < (c.order_index, c.id))""";

	private final JdbcClient source;

	private final JdbcClient target;

	private final long userId;

	TransferCheck(JdbcClient source, JdbcClient target, long userId) {
		this.source = source;
		this.target = target;
		this.userId = userId;
	}

	void run() {
		compare("notebooks", """
				select %s, t.code, n.code, c.color, replace(substr(c.created_at, 1, 19), 'T', ' '),
				       (select group_concat(code) from (select l.code from course_helpers h
				         join languages l on l.id = h.language_id where h.course_id = c.id order by h.position))
				from courses c join languages t on t.id = c.target_language_id
				join languages n on n.id = c.native_language_id""".formatted(SOURCE_NOTEBOOK), """
				select b.position, b.target_language, b.native_language, lower(b.color), %s,
				       (select string_agg(language_code, ',' order by position) from notebook_helper_languages
				         where notebook_id = b.id)
				from notebooks b where b.user_id = :userId""".formatted(seconds("b.created_at")));
		compare("labels", """
				select %s, l.scope, l.name, lower(l.color), replace(substr(l.created_at, 1, 19), 'T', ' ')
				from labels l join courses c on c.id = l.course_id""".formatted(SOURCE_NOTEBOOK), """
				select b.position, lower(l.scope), l.name, l.color, %s
				from labels l join notebooks b on b.id = l.notebook_id
				where b.user_id = :userId""".formatted(seconds("l.created_at")));
		compare("words", """
				select w.uid, %s, w.term, w.lexical_kind, w.phonetic, w.phonetic_native, w.pronunciation_note_native,
				       w.part_of_speech, w.level, w.definition_target, w.example_sentence, w.example_translation,
				       w.synonyms, w.antonyms, w.word_family, w.learning_status, w.review_stage, w.next_review_date,
				       replace(substr(w.learned_at, 1, 19), 'T', ' '), replace(substr(w.created_at, 1, 19), 'T', ' '),
				       replace(substr(w.updated_at, 1, 19), 'T', ' ')
				from words w join courses c on c.id = w.course_id""".formatted(SOURCE_NOTEBOOK), """
				select w.uid, b.position, w.term, lower(w.lexical_kind), w.phonetic, w.phonetic_native,
				       w.pronunciation_note_native, lower(w.part_of_speech), w.level, w.definition_target,
				       w.example_sentence, w.example_translation, w.synonyms, w.antonyms, w.word_family,
				       lower(w.learning_status), w.review_stage, w.next_review_date, %s, %s, %s
				from words w join notebooks b on b.id = w.notebook_id where b.user_id = :userId"""
			.formatted(seconds("w.learned_at"), seconds("w.created_at"), seconds("w.updated_at")));
		compare("meanings", """
				select w.uid, l.code, m.value from word_meanings m join words w on w.id = m.word_id
				join languages l on l.id = m.language_id""", """
				select w.uid, m.language_code, m.value from word_meanings m join words w on w.id = m.word_id
				join notebooks b on b.id = w.notebook_id where b.user_id = :userId""");
		compare("topics", """
				select t.uid, %s, t.title, t.description, t.level, t.status, t.review_stage, t.next_review_date,
				       replace(substr(t.learned_at, 1, 19), 'T', ' '), replace(substr(t.created_at, 1, 19), 'T', ' ')
				from topics t join courses c on c.id = t.course_id""".formatted(SOURCE_NOTEBOOK), """
				select t.uid, b.position, t.title, t.description, t.level, lower(t.learning_status), t.review_stage,
				       t.next_review_date, %s, %s
				from topics t join notebooks b on b.id = t.notebook_id where b.user_id = :userId"""
			.formatted(seconds("t.learned_at"), seconds("t.created_at")));
		compare("assigned labels", """
				select w.uid, l.name from word_labels x join words w on w.id = x.word_id
				join labels l on l.id = x.label_id union all
				select t.uid, l.name from topic_labels x join topics t on t.id = x.topic_id
				join labels l on l.id = x.label_id""", """
				select w.uid, l.name from word_labels x join words w on w.id = x.word_id
				join labels l on l.id = x.label_id join notebooks b on b.id = l.notebook_id
				where b.user_id = :userId union all
				select t.uid, l.name from topic_labels x join topics t on t.id = x.topic_id
				join labels l on l.id = x.label_id join notebooks b on b.id = l.notebook_id
				where b.user_id = :userId""");
		compare("study records", """
				select event_key, kind, mode, hints, mistakes, coalesce(recall_correct, 0),
				       coalesce(recall_attempts, 0), replace(substr(occurred_at, 1, 19), 'T', ' ')
				from study_activities where kind in ('word', 'topic')""", """
				select r.event_key, lower(r.entry_kind), lower(r.mode), r.hints, r.mistakes, r.recall_correct,
				       r.recall_attempts, %s
				from study_records r join notebooks b on b.id = r.notebook_id
				where b.user_id = :userId""".formatted(seconds("r.occurred_at")));
		// Istanbul has been three hours ahead of UTC all year round since 2016.
		compare("daily statistics", """
				select %s, date(a.occurred_at, '+3 hours'), a.mode,
				       count(distinct a.kind || ':' || coalesce(a.entry_uid, 'event:' || a.id))
				from study_activities a join courses c on c.id = a.course_id
				where a.kind in ('word', 'topic') group by c.id, 2, 3""".formatted(SOURCE_NOTEBOOK), """
				select b.position, r.study_day, lower(r.mode), count(distinct r.entry_uid)
				from study_records r join notebooks b on b.id = r.notebook_id
				where b.user_id = :userId group by 1, 2, 3""");
		compare("practice records", """
				select event_key, mode, replace(substr(occurred_at, 1, 19), 'T', ' ')
				from study_activities where kind = 'practice' and mode in %s""".formatted(PythonTransfer.PRACTICE_MODES), """
				select r.event_key, lower(r.mode), %s
				from practice_records r join notebooks b on b.id = r.notebook_id
				where b.user_id = :userId""".formatted(seconds("r.occurred_at")));
		compare("practice sessions", """
				select %s, s.mode, s.revision, json_extract(s.state, '$.draft'), json_extract(s.state, '$.topic'),
				       json_extract(s.state, '$.input_material'), json_extract(s.state, '$.feedback.summary'),
				       json_extract(s.state, '$.assignment.prompt'), json_extract(s.state, '$.material.passage'),
				       json_array_length(s.state, '$.versions'),
				       (select group_concat(json_extract(m.value, '$.text'), char(31))
				        from json_each(s.state, '$.messages') m),
				       (select group_concat(coalesce(json_extract(m.value, '$.transcript_status'), '-')
				               || coalesce(json_extract(m.value, '$.original_text'), ''), char(31))
				        from json_each(s.state, '$.messages') m),
				       json_extract(s.state, '$.speaking_duration_ms'),
				       replace(substr(s.created_at, 1, 19), 'T', ' ')
				from practice_sessions s join courses c on c.id = s.course_id
				where %s""".formatted(SOURCE_NOTEBOOK, PythonTransfer.KEPT_SESSION), """
				select b.position, lower(s.mode), s.revision, s.state ->> 'draft', s.state ->> 'topic',
				       s.state ->> 'input_material', s.state #>> '{feedback,summary}',
				       s.state #>> '{assignment,prompt}', s.state #>> '{material,passage}',
				       jsonb_array_length(s.state -> 'versions'),
				       (select string_agg(m.value ->> 'text', chr(31) order by m.position)
				        from jsonb_array_elements(s.state -> 'messages') with ordinality m(value, position)),
				       (select string_agg(coalesce(m.value ->> 'transcript_status', '-')
				               || coalesce(m.value ->> 'original_text', ''), chr(31) order by m.position)
				        from jsonb_array_elements(s.state -> 'messages') with ordinality m(value, position)),
				       cast(s.state ->> 'speaking_duration_ms' as int),
				       %s
				from practice_sessions s join notebooks b on b.id = s.notebook_id
				where b.user_id = :userId and s.kept""".formatted(seconds("s.created_at")));
		compare("listenings", """
				select %s, s.revision, json_extract(s.state, '$.material.title'),
				       json_extract(s.state, '$.material.passage'), json_extract(s.state, '$.level'),
				       round(json_extract(s.state, '$.audio_position'), 3), replace(json_extract(s.state, '$.selections'), ' ', ''),
				       (select count(*) from json_each(s.state, '$.results') r where json_extract(r.value, '$.correct')),
				       replace(substr(s.created_at, 1, 19), 'T', ' ')
				from practice_sessions s join courses c on c.id = s.course_id
				where %s""".formatted(SOURCE_NOTEBOOK, PythonTransfer.READY_LISTENING), """
				select b.position, l.revision, l.title, l.state #>> '{material,passage}', l.state ->> 'level',
				       cast(round((l.state ->> 'audio_position')::numeric, 3) as double precision),
				       replace(l.state ->> 'selections', ' ', ''), coalesce(l.correct_count, 0), %s
				from listenings l join notebooks b on b.id = l.notebook_id
				where b.user_id = :userId""".formatted(seconds("l.created_at")));
		compare("listening questions", """
				select json_extract(s.state, '$.material.title'), q.key, json_extract(q.value, '$.question'),
				       json_extract(q.value, '$.answer'), json_extract(q.value, '$.explanation'),
				       (select group_concat(o.value, char(31)) from json_each(q.value, '$.options') o)
				from practice_sessions s, json_each(s.state, '$.material.questions') q
				where %s""".formatted(PythonTransfer.READY_LISTENING), """
				select l.title, q.position - 1, q.value ->> 'question', q.value ->> 'answer',
				       q.value ->> 'explanation',
				       (select string_agg(o.value, chr(31) order by o.position)
				        from jsonb_array_elements_text(q.value -> 'options') with ordinality o(value, position))
				from listenings l join notebooks b on b.id = l.notebook_id,
				     jsonb_array_elements(l.state #> '{material,questions}') with ordinality q(value, position)
				where b.user_id = :userId""");
		compare("listening audio", "select audio from practice_sessions where " + PythonTransfer.READY_LISTENING, """
				select a.audio from listening_audio a join listenings l on l.id = a.listening_id
				join notebooks b on b.id = l.notebook_id where b.user_id = :userId""");
		compare("reference audio", "select segment, audio from (" + PythonTransfer.REFERENCE_AUDIO + ")", """
				select a.segment, a.audio from practice_audio a join practice_sessions s on s.id = a.session_id
				join notebooks b on b.id = s.notebook_id where b.user_id = :userId""");
		compare("recordings", """
				select mime, replace(substr(created_at, 1, 19), 'T', ' '), json_extract(details, '$.duration'),
				       json_extract(details, '$.analysis.summary'), audio
				from pronunciation_takes where session_id in (select id from practice_sessions where %s)"""
			.formatted(PythonTransfer.KEPT_SESSION), """
				select t.media_type, %s, t.seconds, t.analysis ->> 'summary', t.audio
				from practice_takes t join practice_sessions s on s.id = t.session_id
				join notebooks b on b.id = s.notebook_id where b.user_id = :userId"""
			.formatted(seconds("t.created_at")));
		// JSON is compared by value: PostgreSQL writes it with other spacing and key order.
		compare("readings", """
				select %s, r.run_id, r.title, r.passage, r.level, r.word_count, r.correct_count,
				       json_array_length(r.questions), replace(json(r.selections), ' ', ''),
				       replace(nullif(json(r.checked_answers), 'null'), ' ', ''), replace(substr(r.finished_at, 1, 19), 'T', ' ')
				from reading_history r join courses c on c.id = r.course_id""".formatted(SOURCE_NOTEBOOK), """
				select b.position, r.run_id, r.title, r.passage, r.level, r.word_count, r.correct_count,
				       jsonb_array_length(r.questions), replace(r.selections::text, ' ', ''),
				       replace(nullif(r.checked_answers, 'null'::jsonb)::text, ' ', ''), %s
				from readings r join notebooks b on b.id = r.notebook_id
				where b.user_id = :userId""".formatted(seconds("r.finished_at")));
		compare("reading questions", """
				select r.run_id, q.key, json_extract(q.value, '$.question'), json_extract(q.value, '$.answer'),
				       json_extract(q.value, '$.explanation'), coalesce(json_extract(q.value, '$.evidence'), ''),
				       (select group_concat(o.value, char(31)) from json_each(q.value, '$.options') o)
				from reading_history r, json_each(r.questions) q""", """
				select r.run_id, q.position - 1, q.value ->> 'question', q.value ->> 'answer',
				       q.value ->> 'explanation', coalesce(q.value ->> 'evidence', ''),
				       (select string_agg(o.value, chr(31) order by o.position)
				        from jsonb_array_elements_text(q.value -> 'options') with ordinality o(value, position))
				from readings r join notebooks b on b.id = r.notebook_id,
				     jsonb_array_elements(r.questions) with ordinality q(value, position)
				where b.user_id = :userId""");
	}

	private static String seconds(String column) {
		return "to_char(" + column + " at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS')";
	}

	private void compare(String what, String sourceSql, String targetSql) {
		List<String> expected = rows(source.sql(sourceSql));
		List<String> actual = rows(target.sql(targetSql).param("userId", userId));
		if (!expected.equals(actual)) {
			// Only numbers: the rows are the user's private notes.
			int expectedRows = expected.size();
			actual.forEach(expected::remove);
			throw new IllegalStateException(("The copied %s differ from the source: %d rows expected, %d found, "
					+ "%d missing or different")
				.formatted(what, expectedRows, actual.size(), expected.size()));
		}
	}

	private static String hash(byte[] content) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
		}
		catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException(ex);
		}
	}

	/** Every row as one text, sorted, so that the order of the rows does not matter. */
	private static List<String> rows(JdbcClient.StatementSpec statement) {
		List<String> rows = new ArrayList<>(statement.query((rs, row) -> {
			List<String> values = new ArrayList<>();
			for (int i = 1; i <= rs.getMetaData().getColumnCount(); i++) {
				boolean sound = "audio".equals(rs.getMetaData().getColumnName(i));
				values.add(sound ? hash(rs.getBytes(i)) : rs.getString(i));
			}
			return values.toString();
		}).list());
		Collections.sort(rows);
		return rows;
	}

}
