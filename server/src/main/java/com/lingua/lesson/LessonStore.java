package com.lingua.lesson;

import java.time.Clock;
import java.util.UUID;

import com.lingua.entry.EntryContent;
import com.lingua.entry.EntryKind;
import com.lingua.entry.EntryProgress;
import com.lingua.notebook.NotebookInfo;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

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

	private final Clock clock;

	LessonStore(LessonRepository lessons, EntryContent entries, EntryProgress progress, Clock clock) {
		this.lessons = lessons;
		this.entries = entries;
		this.progress = progress;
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
			LessonDraft draft) {
		EntryContent.Content entry = lock(notebook, kind, entryId);
		if (!source.equals(LessonSource.of(entry))) {
			throw LessonErrors.staleSession();
		}
		Lesson lesson = lessons.findByEntry(notebook.id(), kind, entryId).orElse(null);
		if (lesson == null) {
			lesson = new Lesson(notebook.id(), kind, entryId, source, draft, clock.instant());
		}
		else if (!lesson.isWrittenFor(source)) {
			lesson.replaceMaterial(source, draft, clock.instant());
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
