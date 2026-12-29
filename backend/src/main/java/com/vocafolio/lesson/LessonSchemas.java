package com.vocafolio.lesson;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** JSON schemas the AI must follow. Field order matters: the model writes in this order. */
final class LessonSchemas {

	private static final Map<String, Object> TEXT = Map.of("type", "string");

	private static final Map<String, Object> EXERCISE = object("sentence", TEXT, "translation", TEXT, "accepted",
			list(TEXT, 0, DraftCheck.MAX_ALTERNATIVES));

	private static final Map<String, Object> EXAMPLE = object("sentence", TEXT, "translation", TEXT, "collocation",
			TEXT);

	private static final Map<String, Object> TEACHING = object("overview", TEXT, "patterns",
			list(object("form", TEXT, "explanation", TEXT), 1, DraftCheck.MAX_PATTERNS), "usage_note", TEXT,
			"common_mistake", TEXT);

	/** Checks and issues come first, so the verdict follows from them. */
	static final Map<String, Object> JUDGEMENT = object("checks",
			object("language", oneOf("target", "other"), "meaning",
					oneOf("complete", "incomplete", "different", "uncertain"), "grammar",
					oneOf("correct", "minor_error", "incorrect", "uncertain"), "focus",
					oneOf("met", "missing", "uncertain"), "mistake", oneOf("none", "small", "several", "serious")),
			"issues",
			list(object("kind", oneOf("meaning", "grammar", "spelling", "focus"), "severity", oneOf("note", "error"),
					"original", TEXT, "replacement", TEXT, "explanation", TEXT), 0, 5),
			"verdict", oneOf("correct", "valid_alternative", "try_again", "uncertain"), "explanation", TEXT,
			"corrected", TEXT, "retry_hint", TEXT, "suggestions",
			list(object("kind", oneOf("word", "topic"), "name", TEXT, "quote", TEXT), 0, 2));

	static final Map<String, Object> JUDGEMENT_REVIEW = object("valid", Map.of("type", "boolean"), "issues",
			list(TEXT, 0, 5));

	static final Map<String, Object> HINT = object("words", list(object("meaning", TEXT, "word", TEXT), 1, 5),
			"skeleton", TEXT);

	private LessonSchemas() {
	}

	static Map<String, Object> draft(LessonPart part) {
		List<Object> fields = new ArrayList<>();
		if (part.teaching()) {
			fields.addAll(List.of("teaching", TEACHING));
		}
		if (part.examples() > 0) {
			fields.addAll(List.of("examples", list(EXAMPLE, part.examples(), part.examples())));
		}
		if (part.arrange() > 0) {
			fields.addAll(List.of("arrange", list(EXERCISE, part.arrange(), part.arrange())));
		}
		if (part.write() > 0) {
			fields.addAll(List.of("write", list(EXERCISE, part.write(), part.write())));
		}
		return object(fields.toArray());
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

	private static Map<String, Object> oneOf(String... values) {
		return Map.of("type", "string", "enum", List.of(values));
	}

	private static Map<String, Object> list(Map<String, Object> items, int min, int max) {
		return Map.of("type", "array", "items", items, "minItems", min, "maxItems", max);
	}

}
