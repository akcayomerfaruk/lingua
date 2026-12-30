package com.vocafolio.ai;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Building blocks for the JSON schema an AI answer must follow. */
public final class AnswerSchema {

	public static final Map<String, Object> TEXT = Map.of("type", "string");

	public static final Map<String, Object> BOOLEAN = Map.of("type", "boolean");

	public static final Map<String, Object> INTEGER = Map.of("type", "integer");

	private AnswerSchema() {
	}

	public static Map<String, Object> oneOf(String... values) {
		return Map.of("type", "string", "enum", List.of(values));
	}

	/**
	 * Without limits, for lists inside lists and long ones: the provider refuses a schema whose limits
	 * multiply. The caller checks the number itself.
	 */
	public static Map<String, Object> array(Map<String, Object> items) {
		return Map.of("type", "array", "items", items);
	}

	public static Map<String, Object> array(Map<String, Object> items, int min, int max) {
		return Map.of("type", "array", "items", items, "minItems", min, "maxItems", max);
	}

	/** Takes name, schema, name, schema...; every field is required. */
	public static Map<String, Object> object(Object... fields) {
		Map<String, Object> properties = new LinkedHashMap<>();
		for (int i = 0; i < fields.length; i += 2) {
			properties.put((String) fields[i], fields[i + 1]);
		}
		return Map.of("type", "object", "properties", properties, "required", new ArrayList<>(properties.keySet()),
				"propertyOrdering", List.copyOf(properties.keySet()));
	}

}
