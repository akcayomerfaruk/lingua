package com.vocafolio.lesson;

import java.time.Clock;

import com.vocafolio.entry.EditGuard;
import com.vocafolio.entry.EntryContent;
import com.vocafolio.entry.EntryKind;
import com.vocafolio.entry.ProgressChoice;

import org.springframework.stereotype.Component;

/**
 * Protects a half-finished lesson when its word or topic is edited. Deliberately not transactional:
 * an import catches the refusal and goes on, and a transaction would already be marked as failed.
 */
@Component
class LessonEditGuard implements EditGuard {

	private final LessonRepository lessons;

	private final Clock clock;

	LessonEditGuard(LessonRepository lessons, Clock clock) {
		this.lessons = lessons;
		this.clock = clock;
	}

	@Override
	public void beforeEdit(Long notebookId, EntryKind kind, Long entryId, EntryContent.Content before,
			EntryContent.Content after, ProgressChoice choice) {
		if (LessonSource.of(before).equals(LessonSource.of(after))) {
			return;
		}
		Lesson lesson = lessons.findByEntry(notebookId, kind, entryId).orElse(null);
		if (lesson == null || !lesson.getAttempt().active()) {
			return;
		}
		if (choice == null) {
			throw LessonErrors.progressChoice(entryId);
		}
		if (choice == ProgressChoice.RESET) {
			lesson.discardProgress(clock.instant());
		}
		// The material is written again when the lesson is next opened; PRESERVE keeps the counts.
	}

}
