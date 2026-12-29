package com.vocafolio.reading;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.study.PracticeRecords;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The readings of a notebook. A reading is kept as soon as its questions are ready; when the last
 * of its questions is checked it is finished and counted as practice in the statistics.
 */
@Service
@Transactional
class ReadingHistory {

	static final int PAGE_SIZE = 8;

	private static final TypeReference<List<StoredQuestion>> QUESTIONS = new TypeReference<>() {
	};

	private static final TypeReference<List<Integer>> CHOICES = new TypeReference<>() {
	};

	private record Row(UUID runId, String title, String passage, String level, java.time.Instant finishedAt,
			List<StoredQuestion> questions, List<Integer> selections, List<Integer> checked, Integer correct) {
	}

	private final NotebookAccess notebooks;

	private final Receipts receipts;

	private final PracticeRecords practice;

	private final JdbcClient jdbc;

	private final JsonMapper json;

	private final Clock clock;

	ReadingHistory(NotebookAccess notebooks, Receipts receipts, PracticeRecords practice, JdbcClient jdbc,
			JsonMapper json, Clock clock) {
		this.notebooks = notebooks;
		this.receipts = receipts;
		this.practice = practice;
		this.jdbc = jdbc;
		this.json = json;
		this.clock = clock;
	}

	/** Keeps a ready reading. Sent again, even after the receipt has expired, it returns the kept one. */
	ReadingResponses.Reading archive(Long userId, Long notebookId, ReadingRequests.Archive request) {
		notebooks.require(userId, notebookId);
		if (find(notebookId, request.runId(), false) == null) {
			var packet = receipts.open(request.questionToken(), userId, notebookId, Receipts.QUESTIONS,
					ReadingWriter.QuestionPacket.class);
			if (!ReadingRules.hash(request.passage()).equals(packet.passageHash())) {
				throw ReadingErrors.invalidSelection();
			}
			String title = request.title() == null ? "" : request.title().strip();
			if (title.isEmpty() && "generate".equals(request.source())) {
				throw ReadingErrors.invalidSelection();
			}
			jdbc.sql("""
					insert into readings (notebook_id, run_id, title, passage, level, word_count, questions,
					                      selections, finished_at)
					values (:notebookId, :runId, :title, :passage, :level, :wordCount, cast(:questions as jsonb),
					        cast(:selections as jsonb), :now)
					on conflict (notebook_id, run_id) do nothing""")
				.param("notebookId", notebookId)
				.param("runId", request.runId())
				.param("title", title.isEmpty() ? ReadingRules.excerptTitle(request.passage()) : title)
				.param("passage", request.passage())
				.param("level", request.level())
				.param("wordCount", ReadingRules.wordCount(request.passage()))
				.param("questions", json.writeValueAsString(packet.questions()))
				.param("selections", json.writeValueAsString(Collections.nCopies(packet.questions().size(), null)))
				.param("now", Timestamp.from(clock.instant()))
				.update();
		}
		return view(require(notebookId, request.runId(), false));
	}

	/** Newest or oldest first; {@code query} is searched in the titles. A page past the last shows the last. */
	@Transactional(readOnly = true)
	ReadingResponses.History page(Long userId, Long notebookId, String query, int page, boolean oldestFirst) {
		notebooks.require(userId, notebookId);
		String search = query == null ? "" : query.strip();
		String where = "where notebook_id = :notebookId and (:search = '' or strpos(search_key(title), search_key(:search)) > 0)";
		int total = jdbc.sql("select count(*) from readings " + where)
			.param("notebookId", notebookId)
			.param("search", search)
			.query(Integer.class)
			.single();
		int pages = Math.max(1, (total + PAGE_SIZE - 1) / PAGE_SIZE);
		int shown = Math.min(Math.max(page, 1), pages);
		String order = oldestFirst ? "finished_at, run_id" : "finished_at desc, run_id desc";
		List<ReadingResponses.HistoryItem> items = jdbc.sql("""
				select run_id, title, level, word_count, jsonb_array_length(questions) as question_count,
				       correct_count, finished_at
				from readings %s order by %s limit :limit offset :offset""".formatted(where, order))
			.param("notebookId", notebookId)
			.param("search", search)
			.param("limit", PAGE_SIZE)
			.param("offset", (shown - 1) * PAGE_SIZE)
			.query((rs, row) -> new ReadingResponses.HistoryItem(rs.getObject("run_id", UUID.class),
					rs.getString("title"), rs.getString("level"), rs.getInt("word_count"), rs.getInt("question_count"),
					rs.getObject("correct_count", Integer.class), rs.getTimestamp("finished_at").toInstant()))
			.list();
		return new ReadingResponses.History(items, shown, pages);
	}

	@Transactional(readOnly = true)
	ReadingResponses.Reading open(Long userId, Long notebookId, UUID runId) {
		notebooks.require(userId, notebookId);
		return view(require(notebookId, runId, false));
	}

	/**
	 * Checks one question. A checked question keeps its first answer. The last check finishes the
	 * reading and records the practice in the same transaction.
	 */
	ReadingResponses.Checked answer(Long userId, Long notebookId, UUID runId, int index, int option) {
		notebooks.require(userId, notebookId);
		Row row = require(notebookId, runId, true);
		if (index >= row.questions().size() || option >= row.questions().get(index).options().size()) {
			throw ReadingErrors.invalidAnswers();
		}
		if (row.correct() == null) {
			List<Integer> answers = row.checked() == null ? new ArrayList<>(Collections.nCopies(row.questions().size(), null))
					: new ArrayList<>(row.checked());
			List<Integer> selections = new ArrayList<>(row.selections());
			while (selections.size() < answers.size()) {
				selections.add(null);
			}
			if (answers.get(index) == null) {
				answers.set(index, option);
				selections.set(index, option);
				boolean complete = answers.stream().allMatch(Objects::nonNull);
				Integer correct = complete ? correctCount(row.questions(), answers) : null;
				jdbc.sql("""
						update readings set selections = cast(:selections as jsonb), checked_answers = cast(:answers as jsonb),
						       correct_count = :correct
						where notebook_id = :notebookId and run_id = :runId""")
					.param("selections", json.writeValueAsString(selections))
					.param("answers", json.writeValueAsString(answers))
					.param("correct", correct)
					.param("notebookId", notebookId)
					.param("runId", runId)
					.update();
				if (complete) {
					practice.record(userId, notebookId, "reading:" + notebookId + ":" + runId,
							PracticeRecords.Mode.READING);
				}
				row = require(notebookId, runId, false);
			}
		}
		return new ReadingResponses.Checked(results(row).get(index));
	}

	/** Deleting a reading keeps its practice in the statistics. */
	void delete(Long userId, Long notebookId, UUID runId) {
		notebooks.require(userId, notebookId);
		jdbc.sql("delete from readings where notebook_id = :notebookId and run_id = :runId")
			.param("notebookId", notebookId)
			.param("runId", runId)
			.update();
	}

	private ReadingResponses.Reading view(Row row) {
		return new ReadingResponses.Reading(row.runId(), row.title(), row.passage(), row.level(), row.finishedAt(),
				row.selections(), row.questions().stream().map(ReadingResponses.Question::of).toList(), results(row));
	}

	/**
	 * One result per question, null where it is not checked yet. A reading finished in the Python
	 * version may have no checked answers: then its selections were graded together.
	 */
	private static List<ReadingResponses.Result> results(Row row) {
		List<ReadingResponses.Result> results = new ArrayList<>();
		List<Integer> answers = row.checked();
		if (answers == null) {
			if (row.correct() == null) {
				return List.of();
			}
			answers = row.selections();
		}
		for (int i = 0; i < row.questions().size(); i++) {
			Integer answer = i < answers.size() ? answers.get(i) : null;
			results.add(answer == null ? null : ReadingResponses.Result.of(row.questions().get(i), answer));
		}
		return results;
	}

	private static int correctCount(List<StoredQuestion> questions, List<Integer> answers) {
		int correct = 0;
		for (int i = 0; i < questions.size(); i++) {
			if (questions.get(i).answer() == answers.get(i)) {
				correct++;
			}
		}
		return correct;
	}

	private Row require(Long notebookId, UUID runId, boolean lock) {
		Row row = find(notebookId, runId, lock);
		if (row == null) {
			throw ReadingErrors.historyMissing();
		}
		return row;
	}

	private Row find(Long notebookId, UUID runId, boolean lock) {
		return jdbc.sql("""
				select run_id, title, passage, level, finished_at, questions, selections, checked_answers, correct_count
				from readings where notebook_id = :notebookId and run_id = :runId""" + (lock ? " for update" : ""))
			.param("notebookId", notebookId)
			.param("runId", runId)
			.query(this::row)
			.optional()
			.orElse(null);
	}

	private Row row(ResultSet rs, int number) throws SQLException {
		String checked = rs.getString("checked_answers");
		return new Row(rs.getObject("run_id", UUID.class), rs.getString("title"), rs.getString("passage"),
				rs.getString("level"), rs.getTimestamp("finished_at").toInstant(),
				json.readValue(rs.getString("questions"), QUESTIONS), json.readValue(rs.getString("selections"), CHOICES),
				checked == null ? null : json.readValue(checked, CHOICES), rs.getObject("correct_count", Integer.class));
	}

}
