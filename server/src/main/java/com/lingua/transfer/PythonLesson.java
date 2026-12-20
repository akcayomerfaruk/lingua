package com.lingua.transfer;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

import tools.jackson.databind.JsonNode;

/** A lesson as the Python version stored it: one JSON document with the material and the current run. */
record PythonLesson(long id, Long wordId, Long topicId, JsonNode content, String createdAt, String updatedAt) {

	private static final int REMEMBERED_SENTENCES = 200;

	/** The entry's fields the material has to match; {@code partOfSpeech} is null for a topic. */
	record Source(String term, String meaning, String partOfSpeech, String level) {
	}

	/** Why the server could not use this lesson, or null if it can. */
	String problem(Source entry) {
		if (entry == null) {
			return "its word or topic was deleted";
		}
		if (content.path("version").asInt(0) != 2 || text(content.path("teaching"), "overview").isBlank()) {
			return "written before lessons had a teaching part";
		}
		if (content.path("needs_refresh").asBoolean(false) || !source().equals(entry)) {
			return "its word or topic was edited afterwards";
		}
		if (content.path("examples").size() != 6 || queue(0).size() != 5 || queue(1).size() != 5) {
			return "incomplete";
		}
		return null;
	}

	private Source source() {
		return new Source(text(content, "term"), text(content, "saved_meaning"),
				wordId == null ? null : nullableText("part_of_speech"), nullableText("level"));
	}

	Map<String, Object> teaching() {
		JsonNode teaching = content.path("teaching");
		Map<String, Object> result = new LinkedHashMap<>();
		result.put("overview", text(teaching, "overview"));
		result.put("patterns", copy(teaching.path("patterns"), "form", "explanation"));
		result.put("usageNote", text(teaching, "usage_note"));
		result.put("commonMistake", text(teaching, "common_mistake"));
		return result;
	}

	List<Map<String, Object>> examples() {
		return copy(content.path("examples"), "sentence", "translation", "collocation");
	}

	Map<String, Object> exercises() {
		return Map.of("arrange", exercises(0), "write", exercises(1));
	}

	private List<Map<String, Object>> exercises(int part) {
		List<Map<String, Object>> exercises = copy(queue(part), "sentence", "translation");
		for (int i = 0; i < exercises.size(); i++) {
			// Python repeats the sentence itself among the accepted answers; here only others are listed.
			Object sentence = exercises.get(i).get("sentence");
			exercises.get(i)
				.put("accepted",
						texts(queue(part).get(i).path("accepted")).filter(answer -> !answer.equals(sentence)).toList());
		}
		return exercises;
	}

	/** True if the questions are still unseen; otherwise the server writes new ones. */
	boolean exercisesReady() {
		JsonNode run = content.path("run");
		boolean touched = run.path("correct").path(0).asInt(0) + run.path("correct").path(1).asInt(0)
				+ run.path("mistakes").asInt(0) + run.path("assisted").asInt(0) > 0;
		return !touched && !run.path("practice_pending").asBoolean(false);
	}

	/** Sentences that new questions must not repeat, the latest last. */
	List<String> usedSentences() {
		Set<String> used = new LinkedHashSet<>();
		texts(content.path("exercise_history")).forEach(used::add);
		texts(content.path("review_sentences")).forEach(used::add);
		texts(content.path("run").path("history")).forEach(used::add);
		if (!exercisesReady()) {
			Stream.of(queue(0), queue(1)).flatMap(JsonNode::valueStream).forEach(item -> used.add(text(item, "sentence")));
		}
		List<String> sentences = new ArrayList<>(used);
		return sentences.subList(Math.max(0, sentences.size() - REMEMBERED_SENTENCES), sentences.size());
	}

	/** The questions of the current run: 0 for arranging, 1 for writing. */
	private JsonNode queue(int part) {
		return content.path("run").path("queues").path(part);
	}

	private static Stream<String> texts(JsonNode array) {
		return array.valueStream().filter(JsonNode::isString).map(JsonNode::stringValue);
	}

	private String nullableText(String field) {
		return content.path(field).isString() ? content.path(field).stringValue() : null;
	}

	private static String text(JsonNode node, String field) {
		return node.path(field).isString() ? node.path(field).stringValue() : "";
	}

	private static List<Map<String, Object>> copy(JsonNode array, String... fields) {
		List<Map<String, Object>> items = new ArrayList<>();
		for (JsonNode node : array) {
			Map<String, Object> item = new LinkedHashMap<>();
			for (String field : fields) {
				item.put(field, text(node, field));
			}
			items.add(item);
		}
		return items;
	}

}
