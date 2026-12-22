package com.lingua.practice;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.jayway.jsonpath.JsonPath;
import com.lingua.ai.AiRequest;
import com.lingua.ai.FakeAi;

import tools.jackson.databind.json.JsonMapper;

/**
 * Writing and chat answers that pass every rule, for the browser tests of the frontend and as a
 * start for the server tests. "ho andato" is the mistake the fake AI finds.
 */
public final class BrowserPractice {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	static final String PLACE = "Nereye gittiğini yaz";

	static final String COMPANY = "Kiminle gittiğini yaz";

	static final String LENGTH = "10-40 kelime yaz";

	static final String MISTAKE = "ho andato";

	private BrowserPractice() {
	}

	public static void answerWith(FakeAi ai) {
		ai.answer("writing_task", request -> task(List.of(PLACE, COMPANY, LENGTH)));
		ai.answer("writing_task_review", request -> "{\"valid\": true, \"issues\": []}");
		ai.answer("writing_feedback", BrowserPractice::feedback);
		ai.answer("writing_feedback_audit", BrowserPractice::feedback);
		ai.answer("writing_hint", request -> "{\"hint\": \"Önce nereye gittiğini yaz.\"}");
		ai.answer("chat_reply", request -> {
			String message = read(request, "$.student_message");
			return JSON.writeValueAsString(Map.of("notes",
					message.contains(MISTAKE) ? List.of(correction("minor")) : List.of(), "reply",
					"Che bello il mare! Con chi sei andato?"));
		});
		ai.answer("chat_hint", request -> "{\"hint\": \"Kiminle gittiğini anlat.\"}");
		ai.answer("chat_analysis", BrowserPractice::analysis);
		ai.answer("chat_analysis_audit", BrowserPractice::analysis);
	}

	static String task(List<String> requirements) {
		Map<String, Object> task = new LinkedHashMap<>();
		task.put("title", "Una giornata speciale");
		task.put("prompt", "Özel bir gününü anlat.");
		task.put("audience", "Bir arkadaşın");
		task.put("purpose", "Gününü paylaşmak");
		task.put("guiding_questions", List.of("Neredeydin?", "Kimler vardı?"));
		task.put("min_words", 10);
		task.put("max_words", 40);
		task.put("requirements", requirements);
		task.put("length_requirement", LENGTH);
		return JSON.writeValueAsString(task);
	}

	/** The place counts as met by "mare" and the company by "sorella"; claims a wrong length. */
	private static String feedback(AiRequest<?> request) {
		String text = read(request, "$.student_text");
		boolean assigned = JSON.writeValueAsString(request.input()).contains("\"assignment\":");
		List<Map<String, Object>> requirements = assigned
				? List.of(requirement(PLACE, "mare", text), requirement(COMPANY, "sorella", text),
						requirement(LENGTH, "nessuna", text))
				: List.of();
		return feedback(requirements, text.contains(MISTAKE) ? List.of(correction("error")) : List.of(), "preserved");
	}

	static String feedback(List<Map<String, Object>> requirements, List<Map<String, Object>> corrections,
			String faithful) {
		Map<String, Object> feedback = new LinkedHashMap<>();
		feedback.put("requirements", requirements);
		feedback.put("corrections", corrections);
		feedback.put("strengths", List.of("Cümlelerin kısa ve anlaşılır."));
		feedback.put("improvements", List.of("Geçmiş zamanda essere kullan."));
		feedback.put("summary", "Anlaşılır bir metin.");
		feedback.put("revision", "Sono andato al mare.");
		feedback.put("revision_faithful", faithful);
		feedback.put("valid", true);
		return JSON.writeValueAsString(feedback);
	}

	static Map<String, Object> requirement(String requirement, String quote, String text) {
		boolean met = text.contains(quote);
		return Map.of("requirement", requirement, "status", met ? "met" : "missing", "evidence", met ? quote : "",
				"explanation", met ? "Metinde var." : "Metinde yok.");
	}

	static Map<String, Object> correction(String kind) {
		return Map.of("quote", MISTAKE, "suggestion", "sono andato", "explanation", "Andare essere ile çekilir.",
				"kind", kind);
	}

	/** Quotes the learner's first message. */
	private static String analysis(AiRequest<?> request) {
		String id = JsonPath.<List<String>>read(JSON.writeValueAsString(request.input()),
				"$.conversation[?(@.role == 'user')].id")
			.getFirst();
		String text = JsonPath.<List<String>>read(JSON.writeValueAsString(request.input()),
				"$.conversation[?(@.role == 'user')].text")
			.getFirst();
		return analysis(id, text, true);
	}

	static String analysis(String messageId, String quote, boolean valid) {
		Map<String, Object> analysis = new LinkedHashMap<>();
		analysis.put("title", "Deniz günü");
		analysis.put("evidence", new ArrayList<>(List.of(Map.of("message_id", messageId, "quote", quote, "explanation",
				"Doğal bir anlatım.", "suggestion", "", "kind", "strength"))));
		analysis.put("strengths", List.of("Sorulara cevap veriyorsun."));
		analysis.put("improvements", List.of("Geçmiş zamanı tekrar et."));
		analysis.put("summary", "Kısa ve anlaşılır bir sohbet.");
		analysis.put("next_step", "Bir sonraki sohbette dünü anlat.");
		analysis.put("valid", valid);
		return JSON.writeValueAsString(analysis);
	}

	@SuppressWarnings("unchecked")
	private static <T> T read(AiRequest<?> request, String path) {
		return (T) JsonPath.read(JSON.writeValueAsString(request.input()), path);
	}

}
