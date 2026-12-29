package com.vocafolio.suggestion;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** JSON schemas the AI must follow. Field order matters: the model writes in this order. */
final class SuggestionSchemas {

	private static final Map<String, Object> TEXT = Map.of("type", "string");

	private static final Map<String, Object> LEVEL = Map.of("type", "string", "enum",
			List.of("A1", "A2", "B1", "B2", "C1", "C2"));

	private static final Map<String, Object> PART_OF_SPEECH = Map.of("type", "string", "enum", PartsOfSpeech.ALL);

	static final Map<String, Object> DETAILS = object("part_of_speech", PART_OF_SPEECH, "phonetic", TEXT,
			"phonetic_native", TEXT, "pronunciation_note_native", TEXT, "level", LEVEL, "definition_target", TEXT,
			"example_sentence", TEXT, "example_translation", TEXT, "synonyms", TEXT, "antonyms", TEXT,
			"word_family", TEXT);

	static final Map<String, Object> PRONUNCIATION = object("phonetic", TEXT, "phonetic_native", TEXT,
			"pronunciation_note_native", TEXT, "reliable", Map.of("type", "boolean"));

	static final Map<String, Object> TOPIC = object("corrected_title", TEXT, "description", TEXT, "level", LEVEL);

	private SuggestionSchemas() {
	}

	/** The spelling comes first, so the senses follow from it. Each has a meaning for every given language. */
	static Map<String, Object> senses(List<String> meaningLanguages) {
		Object[] meanings = new Object[meaningLanguages.size() * 2];
		for (int i = 0; i < meaningLanguages.size(); i++) {
			meanings[2 * i] = meaningLanguages.get(i);
			meanings[2 * i + 1] = TEXT;
		}
		Map<String, Object> sense = object("part_of_speech", PART_OF_SPEECH, "meanings", object(meanings));
		return object("corrected_term", TEXT, "senses",
				Map.of("type", "array", "items", sense, "minItems", 1, "maxItems", SuggestionPrompts.MAX_SENSES));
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

}
