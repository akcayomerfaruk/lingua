package com.vocafolio.lesson;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

import com.vocafolio.entry.EntryKind;
import com.vocafolio.notebook.NotebookInfo;

/** The description of the studied entry that goes with every question to the AI. */
final class LessonContext {

	private LessonContext() {
	}

	static Map<String, Object> of(NotebookInfo notebook, EntryKind kind, LessonSource source) {
		Map<String, Object> context = new LinkedHashMap<>();
		context.put("kind", kind);
		context.put("term", source.term());
		context.put("saved_meaning", source.meaning());
		context.put("part_of_speech", source.partOfSpeech());
		context.put("level", source.level());
		context.put("target_language", languageName(notebook.targetLanguage()));
		context.put("native_language", languageName(notebook.nativeLanguage()));
		return context;
	}

	private static String languageName(String code) {
		return Locale.of(code).getDisplayLanguage(Locale.ENGLISH);
	}

}
