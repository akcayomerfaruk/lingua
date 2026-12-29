package com.vocafolio.practice;

import java.util.List;
import java.util.Map;

import com.jayway.jsonpath.JsonPath;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.ai.FakeAi;

import tools.jackson.databind.json.JsonMapper;

/** Shadowing and pronunciation answers that pass every rule. */
public final class BrowserSound {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	static final String PASSAGE = "Il gatto dorme sul letto. La gatta beve il latte!";

	private BrowserSound() {
	}

	public static void answerWith(FakeAi ai) {
		ai.answer("sound_text", request -> JSON.writeValueAsString(
				Map.of("title", "Il gatto", "passage", PASSAGE, "focus_note", "Çift ünsüzleri uzat.")));
		ai.answer("sound_text_review", request -> "{\"valid\": true, \"issues\": []}");
		ai.answer("pronunciation_feedback", request -> feedback(reference(request, "$.reference"), true));
		ai.answer("pronunciation_audit", request -> feedback(reference(request, "$.context.reference"), true));
	}

	/** Remarks on the first word of the reference. */
	static String feedback(String reference, boolean valid) {
		return JSON.writeValueAsString(Map.of("status", "reviewed", "transcript", reference, "observations",
				List.of(Map.of("quote", reference.split(" ")[0], "explanation", "Kısa kaldı.", "practice",
						"Üç kez yavaşça söyle.")),
				"summary", "Anlaşılır bir okuma.", "next_step", "Bir kez daha dinle.", "valid", valid));
	}

	private static String reference(AiRequest<?> request, String path) {
		return JsonPath.read(JSON.writeValueAsString(request.input()), path);
	}

}
