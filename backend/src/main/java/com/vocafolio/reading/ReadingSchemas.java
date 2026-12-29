package com.vocafolio.reading;

import static com.vocafolio.ai.AnswerSchema.BOOLEAN;
import static com.vocafolio.ai.AnswerSchema.TEXT;
import static com.vocafolio.ai.AnswerSchema.array;
import static com.vocafolio.ai.AnswerSchema.object;

import java.util.List;
import java.util.Map;

/** JSON schemas the AI must follow. Field order matters: the model writes in this order. */
final class ReadingSchemas {

	static final Map<String, Object> PASSAGE = object("title", TEXT, "passage", TEXT);

	static final Map<String, Object> QUESTIONS = object("questions",
			array(object("question", TEXT, "options", array(TEXT, 2, 5), "answer", Map.of("type", "integer"),
					"explanation", TEXT, "evidence", TEXT), 4, 4));

	static final Map<String, Object> REVIEW = object("valid", BOOLEAN, "issues", array(TEXT, 0, 6), "edits",
			array(object("field", TEXT, "text", TEXT), 0, 12));

	static final Map<String, Object> SENSE_MATCH = object("existing_id",
			Map.of("type", "integer", "nullable", true));

	private ReadingSchemas() {
	}

	/** {@code meaningLanguages} are the codes every word meaning is given in. */
	static Map<String, Object> analysis(List<String> meaningLanguages) {
		return object("explanation", TEXT, "kind", Map.of("type", "string", "enum", List.of("word", "phrase", "topic")),
				"reliable", BOOLEAN, "term", TEXT, "meaning", TEXT, "part_of_speech", TEXT, "level",
				Map.of("type", "string", "description", "A1, A2, B1, B2, C1 or C2 for reliable entries; empty otherwise."),
				"description", TEXT, "example", TEXT, "translation", TEXT, "meanings", languages(meaningLanguages),
				"usage", TEXT, "reason", Map.of("type", "string", "description",
						"Empty if reliable; unsupported_kind or insufficient_context otherwise."),
				"other_meanings", array(TEXT, 0, 2));
	}

	static Map<String, Object> meanings(List<String> languages) {
		return object("meanings", languages(languages));
	}

	private static Map<String, Object> languages(List<String> codes) {
		Object[] fields = new Object[codes.size() * 2];
		for (int i = 0; i < codes.size(); i++) {
			fields[2 * i] = codes.get(i);
			fields[2 * i + 1] = TEXT;
		}
		return object(fields);
	}

}
