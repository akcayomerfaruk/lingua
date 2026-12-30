package com.vocafolio.lesson;

import java.sql.Timestamp;
import java.sql.Types;
import java.time.Clock;
import java.util.UUID;

import com.vocafolio.entry.EntryContent;
import com.vocafolio.entry.EntryKind;
import com.vocafolio.entry.EntryProgress;
import com.vocafolio.notebook.NotebookInfo;
import com.vocafolio.study.FinishedLesson;
import com.vocafolio.study.StudyCompletion;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.json.JsonMapper;

/**
 * The short transactions around a lesson. Nothing here calls the AI. Every change locks the word or
 * topic first, so an edit or a second request cannot slip in between the check and the write.
 */
@Component
@Transactional
class LessonStore {

	private final LessonRepository lessons;

	private final EntryContent entries;

	private final EntryProgress progress;

	private final StudyCompletion completion;

	private final JdbcClient jdbc;

	private final JsonMapper json;

	private final Clock clock;

	LessonStore(LessonRepository lessons, EntryContent entries, EntryProgress progress,
			StudyCompletion completion, JdbcClient jdbc, JsonMapper json, Clock clock) {
		this.lessons = lessons;
		this.entries = entries;
		this.progress = progress;
		this.completion = completion;
		this.jdbc = jdbc;
		this.json = json;
		this.clock = clock;
	}

	/** {@code lesson} is null if the entry has none yet. */
	record Snapshot(LessonSource source, Lesson lesson) {

		boolean hasCurrentMaterial() {
			return lesson != null && lesson.isWrittenFor(source);
		}

	}

	@Transactional(readOnly = true)
	Snapshot read(NotebookInfo notebook, EntryKind kind, Long entryId) {
		return new Snapshot(LessonSource.of(entries.read(notebook, kind, entryId)),
				lessons.findByEntry(notebook.id(), kind, entryId).orElse(null));
	}

	@Transactional(readOnly = true)
	Lesson find(NotebookInfo notebook, Long lessonId) {
		return lessons.findByIdAndNotebookId(lessonId, notebook.id()).orElseThrow(LessonErrors::notFound);
	}

	@Transactional(readOnly = true)
	LessonResponse view(NotebookInfo notebook, Long lessonId) {
		Lesson lesson = find(notebook, lessonId);
		EntryContent.Content entry = entries.read(notebook, lesson.getKind(), lesson.getEntryId());
		requireCurrentMaterial(lesson, entry);
		return LessonResponse.of(lesson, entry);
	}

	LessonResponse open(NotebookInfo notebook, EntryKind kind, Long entryId, boolean newAttempt) {
		EntryContent.Content entry = lock(notebook, kind, entryId);
		Lesson lesson = lessons.findByEntry(notebook.id(), kind, entryId).orElseThrow(LessonErrors::staleSession);
		requireCurrentMaterial(lesson, entry);
		if (newAttempt) {
			lesson.startNewAttempt(clock.instant());
		}
		return LessonResponse.of(lessons.saveAndFlush(lesson), entry);
	}

	/** Publishes material only if the entry still says what the material was written for. */
	LessonResponse saveMaterial(NotebookInfo notebook, EntryKind kind, Long entryId, LessonSource source,
			LessonDraft draft, boolean keepProgress) {
		EntryContent.Content entry = lock(notebook, kind, entryId);
		if (!source.equals(LessonSource.of(entry))) {
			throw LessonErrors.staleSession();
		}
		Lesson lesson = lessons.findByEntry(notebook.id(), kind, entryId).orElse(null);
		if (lesson == null) {
			lesson = new Lesson(notebook.id(), kind, entryId, source, draft, clock.instant());
		}
		else if (!lesson.isWrittenFor(source)) {
			lesson.replaceMaterial(source, draft, keepProgress, clock.instant());
		}
		// Otherwise a simultaneous request was faster; its material is kept.
		return LessonResponse.of(lessons.saveAndFlush(lesson), entry);
	}

	LessonResponse saveExercises(NotebookInfo notebook, Lesson read, UUID attemptId, Exercises exercises) {
		EntryContent.Content entry = lock(notebook, read.getKind(), read.getEntryId());
		Lesson lesson = find(notebook, read.getId());
		requireCurrentMaterial(lesson, entry);
		if (!lesson.getAttemptId().equals(attemptId)) {
			throw LessonErrors.staleSession();
		}
		if (!lesson.isExercisesReady()) {
			lesson.prepareExercises(exercises, clock.instant());
		}
		return LessonResponse.of(lessons.saveAndFlush(lesson), entry);
	}

	@Transactional(readOnly = true)
	boolean isRepeated(Long lessonId, UUID requestId) {
		return jdbc.sql("select count(*) from lesson_actions where lesson_id = ? and request_id = ?")
			.params(lessonId, requestId)
			.query(Integer.class)
			.single() > 0;
	}

	/** The version stays the same: for the screen that shows the lesson nothing has changed. */
	void pause(Lesson read, Pause pause) {
		jdbc.sql("update lessons set pause = cast(:pause as jsonb) where id = :id and version = :version")
			.param("pause", json.writeValueAsString(pause))
			.param("id", read.getId())
			.param("version", read.getVersion())
			.update();
	}

	/**
	 * Saves one action. {@code read} is the lesson the step was worked out from. The tenth right
	 * answer also finishes the study in the same transaction: record, status and next review.
	 */
	LessonResponse save(Long userId, NotebookInfo notebook, Lesson read, LessonActionRequest request,
			LessonStep step, boolean stillPaused) {
		EntryContent.Content entry = lock(notebook, read.getKind(), read.getEntryId());
		Lesson lesson = find(notebook, read.getId());
		requireCurrentMaterial(lesson, entry);
		if (isRepeated(lesson.getId(), request.requestId())) {
			return LessonResponse.of(lesson, entry);
		}
		if (!lesson.getVersion().equals(read.getVersion())) {
			throw LessonErrors.staleSession();
		}
		record(lesson, request, step);
		boolean finishes = step.attempt().finished() && !lesson.getAttempt().finished();
		lesson.apply(step, request.action() == LessonAction.RESTART, stillPaused, clock.instant());
		lessons.saveAndFlush(lesson);
		if (finishes) {
			Attempt attempt = step.attempt();
			completion.finish(userId, new FinishedLesson("lesson:" + lesson.getId() + ":" + lesson.getAttemptId(),
					notebook.id(), lesson.getKind(), lesson.getEntryId(), attempt.hints() + attempt.reveals(),
					attempt.mistakes(), attempt.recallCorrect(), attempt.recallAttempts()));
			entry = entries.read(notebook, lesson.getKind(), lesson.getEntryId());
		}
		return LessonResponse.of(lesson, entry);
	}

	private void record(Lesson lesson, LessonActionRequest request, LessonStep step) {
		jdbc.sql("""
				insert into lesson_actions (lesson_id, request_id, attempt_id, action, exercise, answer, judgement,
				                            occurred_at)
				values (:lessonId, :requestId, :attemptId, :action, cast(:exercise as jsonb), :answer,
				        cast(:judgement as jsonb), :now)""")
			.param("lessonId", lesson.getId())
			.param("requestId", request.requestId())
			.param("attemptId", lesson.getAttemptId())
			.param("action", request.action().name())
			.param("exercise", step.exercise() == null ? null : json.writeValueAsString(step.exercise()), Types.VARCHAR)
			.param("answer", step.answer(), Types.VARCHAR)
			.param("judgement", step.judgement() == null ? null : json.writeValueAsString(step.judgement()),
					Types.VARCHAR)
			.param("now", Timestamp.from(clock.instant()))
			.update();
	}

	private EntryContent.Content lock(NotebookInfo notebook, EntryKind kind, Long entryId) {
		progress.startLearning(notebook.id(), kind, entryId, clock.instant());
		return entries.read(notebook, kind, entryId);
	}

	private static void requireCurrentMaterial(Lesson lesson, EntryContent.Content entry) {
		if (!lesson.isWrittenFor(LessonSource.of(entry))) {
			throw LessonErrors.refreshRequired();
		}
	}

}
