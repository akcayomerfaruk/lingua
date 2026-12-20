package com.lingua.lesson;

import java.util.List;
import java.util.UUID;

import com.lingua.entry.EntryContent;
import com.lingua.entry.EntryKind;

/** The exercises stay on the server: they contain the answers. */
record LessonResponse(Long id, EntryKind kind, Long entryId, Long version, UUID attemptId, boolean exercisesReady,
		String term, String meaning, String partOfSpeech, String level, String phonetic, String phoneticNative,
		String pronunciationNote, Teaching teaching, List<Example> examples) {

	static LessonResponse of(Lesson lesson, EntryContent.Content entry) {
		return new LessonResponse(lesson.getId(), lesson.getKind(), lesson.getEntryId(), lesson.getVersion(),
				lesson.getAttemptId(), lesson.isExercisesReady(), entry.term(), entry.meaning(), entry.partOfSpeech(),
				entry.level(), entry.phonetic(), entry.phoneticNative(), entry.pronunciationNote(),
				lesson.getTeaching(), lesson.getExamples());
	}

}
