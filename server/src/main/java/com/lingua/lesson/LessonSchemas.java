package com.lingua.lesson;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** JSON schemas the AI must follow. Field order matters: the model writes in this order. */
final class LessonSchemas {

	private static final Map<String, Object> TEXT = Map.of("type", "string");

	private static final Map<String, Object> EXERCISES = list(object("sentence", TEXT, "translation", TEXT, "accepted",
			list(TEXT, 0, DraftCheck.MAX_ALTERNATIVES)), DraftCheck.EXERCISES, DraftCheck.EXERCISES);

	static final Map<String, Object> FULL_LESSON = object("teaching",
			object("overview", TEXT, "patterns",
					list(object("form", TEXT, "explanation", TEXT), 1, DraftCheck.MAX_PATTERNS), "usage_note", TEXT,
					"common_mistake", TEXT),
			"examples",
			list(object("sentence", TEXT, "translation", TEXT, "collocation", TEXT), DraftCheck.EXAMPLES,
					DraftCheck.EXAMPLES),
			"arrange", EXERCISES, "write", EXERCISES);

	static final Map<String, Object> EXERCISES_ONLY = object("arrange", EXERCISES, "write", EXERCISES);

	private LessonSchemas() {
	}

	static Map<String, Object> review(int nativeTexts) {
		return object("valid", Map.of("type", "boolean"), "issues", list(TEXT, 0, 8), "native_texts",
				list(TEXT, nativeTexts, nativeTexts));
	}

	/** Takes name, schema, name, schema...; every field is required. */
	private static Map<String, Object> object(Object... fields) {
		Map<String, Object> properties = new LinkedHashMap<>();
		for (int i = 0; i < fields.length; i += 2) {
			properties.put((String) fields[i], fields[i + 1]);
		}
		return Map.of("type", "object", "properties", properties, "required", new ArrayList<>(properties.keySet()),
				"propertyOrdering", List.copyOf(properties.keySet()));
	}

	private static Map<String, Object> list(Map<String, Object> items, int min, int max) {
		return Map.of("type", "array", "items", items, "minItems", min, "maxItems", max);
	}

}
