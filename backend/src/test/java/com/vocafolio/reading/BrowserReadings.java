package com.vocafolio.reading;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.jayway.jsonpath.JsonPath;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.ai.FakeAi;

import tools.jackson.databind.json.JsonMapper;

/**
 * Reading answers that pass every rule, for the browser tests of the frontend and as a start for
 * the server tests. Texts are Italian with a Turkish native and an English helper language.
 */
public final class BrowserReadings {

	static final JsonMapper JSON = JsonMapper.builder().build();

	static final String OPENING = "Marco va al mare con sua sorella. Il sole è caldo e l'acqua è fresca.";

	private static final String FILLER = " Poi camminano piano sulla spiaggia.";

	static final String APPROVED = "{\"valid\": true, \"issues\": [], \"edits\": []}";

	private BrowserReadings() {
	}

	public static void answerWith(FakeAi ai) {
		ai.answer("reading_passage", request -> passage("Una giornata al mare", read(request, "$.length.aim")));
		ai.answer("reading_passage_length",
				request -> passage("Una giornata al mare", read(request, "$.length.aim")));
		ai.answer("reading_audit", request -> APPROVED);
		ai.answer("reading_questions", request -> questions(read(request, "$.passage")));
		ai.answer("reading_explain", BrowserReadings::explain);
		ai.answer("reading_same_entry", request -> "{\"existing_id\": null}");
		ai.answer("reading_meanings", request -> "{\"meanings\": {\"en\": \"beach\"}}");
	}

	/** A text of exactly {@code words} words that starts with {@link #OPENING}. */
	static String text(int words) {
		StringBuilder text = new StringBuilder(OPENING);
		while (ReadingRules.wordCount(text.toString()) + 5 <= words) {
			text.append(FILLER);
		}
		while (ReadingRules.wordCount(text.toString()) < words) {
			text.append(" ancora");
		}
		return text.toString();
	}

	static String passage(String title, int words) {
		return JSON.writeValueAsString(Map.of("title", title, "passage", text(words)));
	}

	/** Four questions whose evidence is the start of the given text; the right option is the first. */
	static String questions(String passage) {
		String evidence = passage.substring(0, Math.min(20, passage.length()));
		List<Map<String, Object>> questions = new ArrayList<>();
		for (String asked : List.of("Chi va al mare?", "Com'è il sole?", "Com'è l'acqua?", "Dove camminano?")) {
			questions.add(Map.of("question", asked, "options", List.of("Marco", "Luca", "Anna"), "answer", 0,
					"explanation", "Metinde böyle yazıyor.", "evidence", evidence));
		}
		return JSON.writeValueAsString(Map.of("questions", questions));
	}

	/** "mare" and "gatto" are words; any whole sentence is a grammar topic; anything else needs more context. */
	static String explain(AiRequest<?> request) {
		String selection = read(request, "$.selection");
		List<String> sentences = read(request, "$.source_sentences");
		Boolean whole = read(request, "$.whole_sentence");
		if (whole) {
			return analysis("topic", true, "Presente indicativo", "Şimdiki zaman", "", sentences.getFirst(),
					"Şu anda olan ya da her zaman olan işleri anlatır.");
		}
		if ("mare".equals(selection)) {
			return analysis("word", true, "mare", "deniz", "noun", sentences.getFirst(), "");
		}
		if ("gatto".equals(selection)) {
			return analysis("word", true, "gatto", "kedi", "noun", sentences.getFirst(), "");
		}
		if ("nero".equals(selection)) {
			return analysis("word", true, "nero", "siyah", "adjective", sentences.getFirst(), "");
		}
		if ("gatto nero".equals(selection)) {
			return analysis("topic", true, "Place of the adjective", "Sıfatın yeri", "", sentences.getFirst(),
					"Sıfat çoğunlukla ismin ardından gelir.");
		}
		if ("sorella".equals(selection)) {
			return analysis("word", true, "sorella", "kız kardeş", "noun", sentences.getFirst(), "", "anne",
					"komşu");
		}
		return analysis("word", false, "", "", "", "", "");
	}

	static String analysis(String kind, boolean reliable, String term, String meaning, String partOfSpeech,
			String example, String description, String... otherMeanings) {
		Map<String, Object> answer = new LinkedHashMap<>();
		answer.put("explanation", reliable ? "Bu metinde " + meaning + " anlamında." : "Biraz daha uzun bir parça seç.");
		answer.put("kind", kind);
		answer.put("reliable", reliable);
		answer.put("term", term);
		answer.put("meaning", meaning);
		answer.put("part_of_speech", partOfSpeech);
		answer.put("level", reliable ? "A1" : "");
		answer.put("description", description);
		answer.put("example", example);
		answer.put("translation", reliable ? "Marco kız kardeşiyle denize gider." : "");
		answer.put("meanings", reliable && !"topic".equals(kind) ? Map.of("tr", meaning, "en", "sea")
				: Map.of("tr", "", "en", ""));
		answer.put("usage", reliable ? "Genellikle 'al mare' diye kullanılır." : "");
		answer.put("reason", reliable ? "" : "insufficient_context");
		answer.put("other_meanings", List.of(otherMeanings));
		return JSON.writeValueAsString(answer);
	}

	@SuppressWarnings("unchecked")
	static <T> T read(AiRequest<?> request, String path) {
		return (T) JsonPath.read(JSON.writeValueAsString(request.input()), path);
	}

}
