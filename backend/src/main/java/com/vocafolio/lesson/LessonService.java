package com.vocafolio.lesson;

import java.util.List;

import com.vocafolio.entry.EntryKind;
import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.notebook.NotebookInfo;

import org.springframework.stereotype.Service;

/**
 * Opens lessons. Deliberately not transactional: writing material takes many seconds, and a
 * transaction would hold a database connection all that time.
 */
@Service
class LessonService {

	private final NotebookAccess notebooks;

	private final LessonStore store;

	private final LessonWriter writer;

	LessonService(NotebookAccess notebooks, LessonStore store, LessonWriter writer) {
		this.notebooks = notebooks;
		this.store = store;
		this.writer = writer;
	}

	LessonResponse get(Long userId, Long notebookId, Long lessonId) {
		return store.view(notebooks.require(userId, notebookId), lessonId);
	}

	/** Existing material is reused without the AI unless the entry was edited since. */
	LessonResponse open(Long userId, Long notebookId, OpenLessonRequest request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		EntryKind kind = request.wordId() != null ? EntryKind.WORD : EntryKind.TOPIC;
		Long entryId = request.wordId() != null ? request.wordId() : request.topicId();

		LessonStore.Snapshot found = store.read(notebook, kind, entryId);
		if (found.hasCurrentMaterial()) {
			return store.open(notebook, kind, entryId, request.newAttempt());
		}
		LessonDraft draft = writer.write(userId, request.model(),
				new LessonWriter.Task(notebook, kind, found.source(), LessonPart.LESSON, List.of(),
						WordRange.of(found.source().level())));
		boolean goesOn = !request.newAttempt() || (found.lesson() != null && found.lesson().isPaused());
		return store.saveMaterial(notebook, kind, entryId, found.source(), draft, goesOn);
	}

	/** Writes the exercises of a new attempt while the user reads the teaching. */
	LessonResponse prepareExercises(Long userId, Long notebookId, Long lessonId, PrepareExercisesRequest request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		LessonResponse view = store.view(notebook, lessonId);
		if (!view.attemptId().equals(request.attemptId())) {
			throw LessonErrors.staleSession();
		}
		if (view.exercisesReady()) {
			return view;
		}
		Lesson lesson = store.find(notebook, lessonId);
		LessonDraft draft = writer.write(userId, request.model(), new LessonWriter.Task(notebook, lesson.getKind(),
				lesson.getSource(), LessonPart.EXERCISES, lesson.knownSentences(),
				WordRange.of(lesson.getSource().level())));
		return store.saveExercises(notebook, lesson, request.attemptId(), draft.exercises());
	}

}
