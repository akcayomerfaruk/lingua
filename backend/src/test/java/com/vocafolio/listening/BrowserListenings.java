package com.vocafolio.listening;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.jayway.jsonpath.JsonPath;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.ai.FakeAi;

import tools.jackson.databind.json.JsonMapper;

/**
 * Listening answers that pass every rule, for the browser tests of the frontend and as a start for
 * the server tests. The right option is always the first.
 */
public final class BrowserListenings {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	static final String TITLE = "Una giornata al mare";

	static final String OPENING = "Marco va al mare con sua sorella. Il sole è caldo.";

	static final String APPROVED = "{\"valid\": true, \"issues\": [], \"edits\": []}";

	private BrowserListenings() {
	}

	public static void answerWith(FakeAi ai) {
		ai.answer("listening_text", request -> material(TITLE, text(read(request, "$.min_words"))));
		ai.answer("listening_own_text",
				request -> JSON.writeValueAsString(Map.of("title", TITLE, "questions", questions(read(request, "$.source")))));
		ai.answer("listening_passage",
				request -> JSON.writeValueAsString(Map.of("title", TITLE, "passage", text(read(request, "$.words")))));
		ai.answer("listening_passage_length", request -> JSON
			.writeValueAsString(Map.of("title", TITLE, "passage", "Di nuovo. " + text(read(request, "$.words")))));
		ai.answer("listening_questions", request -> {
			List<Map<String, Object>> questions = questions(OPENING);
			questions.forEach(question -> {
				question.remove("evidence");
				question.put("evidence_sentence", 2);
			});
			return JSON.writeValueAsString(Map.of("questions", questions));
		});
		ai.answer("listening_audit", request -> APPROVED);
	}

	static String text(int words) {
		return OPENING + " Poi camminano piano sulla spiaggia.".repeat(Math.max(0, (words - 10) / 5));
	}

	static String material(String title, String passage) {
		return JSON.writeValueAsString(Map.of("title", title, "passage", passage, "questions", questions(passage)));
	}

	static List<Map<String, Object>> questions(String passage) {
		List<Map<String, Object>> questions = new ArrayList<>();
		for (int i = 1; i <= ListeningRules.QUESTIONS; i++) {
			Map<String, Object> question = new LinkedHashMap<>();
			question.put("question", "Domanda " + i + "?");
			question.put("options", List.of("Giusta " + i, "Sbagliata " + i, "Altra " + i));
			question.put("evidence", passage.substring(0, Math.min(20, passage.length())));
			question.put("answer", 0);
			question.put("explanation", "Açıklama " + i);
			question.put("option_feedback", List.of("Doğru " + i, "Yanlış " + i, "Bu da değil " + i));
			questions.add(question);
		}
		return questions;
	}

	private static <T> T read(AiRequest<?> request, String path) {
		return JsonPath.read(JSON.writeValueAsString(request.input()), path);
	}

}
