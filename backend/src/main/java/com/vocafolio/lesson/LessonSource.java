package com.vocafolio.lesson;

import com.vocafolio.entry.EntryContent;

/** The notebook fields a lesson's material depends on. Equal sources can share material. */
record LessonSource(String term, String meaning, String partOfSpeech, String level) {

	static LessonSource of(EntryContent.Content entry) {
		return new LessonSource(entry.term(), entry.meaning(), entry.partOfSpeech(), entry.level());
	}

}
