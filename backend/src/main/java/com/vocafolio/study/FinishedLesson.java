package com.vocafolio.study;

import com.vocafolio.entry.EntryKind;

/** {@code eventKey} names this one lesson run; the same key never counts twice. */
public record FinishedLesson(String eventKey, Long notebookId, EntryKind kind, Long entryId, int hints, int mistakes,
		int recallCorrect, int recallAttempts) {
}
