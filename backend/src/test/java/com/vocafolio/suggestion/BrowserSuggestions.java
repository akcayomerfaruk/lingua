package com.vocafolio.suggestion;

import com.vocafolio.ai.AiRequest;
import com.vocafolio.ai.FakeAi;

/** Fixed suggestion answers for the browser tests of the frontend. */
public final class BrowserSuggestions {

	private BrowserSuggestions() {
	}

	public static void answerWith(FakeAi ai) {
		// "arancya" and "Pasato" stand for misspelled input.
		ai.answer("suggest_senses", request -> """
				{"corrected_term": "%s",
				 "senses": [{"part_of_speech": "noun", "meanings": {"tr": "portakal"}},
				            {"part_of_speech": "adjective", "meanings": {"tr": "turuncu"}}]}""".formatted(asked(request, "arancya") ? "arancia" : ""));
		ai.answer("suggest_details", request -> """
				{"part_of_speech": "noun", "phonetic": "/aˈrantʃa/", "phonetic_native": "a-RAN-ça",
				 "pronunciation_note_native": "Vurgu ikinci hecede", "level": "A1",
				 "definition_target": "un frutto", "example_sentence": "Mangio un'arancia",
				 "example_translation": "Bir portakal yerim", "synonyms": "", "antonyms": "",
				 "word_family": "aranciata: portakal gazozu, arancione: turuncu"}""");
		ai.answer("review_pronunciation", request -> """
				{"phonetic": "/aˈrantʃa/", "phonetic_native": "a-RAN-ça",
				 "pronunciation_note_native": "Vurgu ikinci hecede, ç sesiyle.", "reliable": true}""");
		ai.answer("suggest_topic", request -> "{\"corrected_title\": \"" + (asked(request, "Pasato") ? "Passato prossimo" : "")
				+ "\", \"description\": \"Geçmişte biten olaylar için kullanılır.\", \"level\": \"A2\"}");
	}

	private static boolean asked(AiRequest<?> request, String text) {
		return request.input().toString().contains(text);
	}

}
