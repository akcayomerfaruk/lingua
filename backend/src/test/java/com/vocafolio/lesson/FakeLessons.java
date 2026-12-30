package com.vocafolio.lesson;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.IntFunction;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import com.jayway.jsonpath.JsonPath;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.ai.FakeAi;

import tools.jackson.databind.json.JsonMapper;

/**
 * Lets the fake AI write lessons that pass every check. All sentences are different, and "Kedi 7" is
 * always the translation of "Arrange gatto 7." or "Write gatto 7.".
 */
class FakeLessons {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private final AtomicInteger sentence = new AtomicInteger();

	void answerWith(FakeAi ai) {
		ai.reset();
		ai.answer("write_lesson", request -> lesson(6));
		ai.answer("write_exercises", request -> "{" + exercises() + "}");
		ai.answer("write_one_arrange", request -> "{\"arrange\": [" + arrange(1) + "]}");
		ai.answer("write_one_write", request -> "{\"write\": [" + write(1) + "]}");
		ai.answer("translate_back", request -> translatedBack(request, "gatto"));
		ai.answer("review_lesson", FakeLessons::approval);
	}

	String lesson(int examples) {
		return """
				{"teaching": {"overview": "Kısa anlatım", "patterns": [{"form": "il gatto", "explanation": "kedi"}],
				              "usage_note": "", "common_mistake": "Dikkat"},
				 "examples": [%s], %s}""".formatted(items("Example", examples, n -> "\"collocation\": \"il gatto\""),
				exercises());
	}

	String exercises() {
		return "\"arrange\": [%s], \"write\": [%s]".formatted(arrange(5), write(5));
	}

	String arrange(int count) {
		return items("Arrange", count, n -> "\"accepted\": []");
	}

	String write(int count) {
		return items("Write", count, n -> """
				"parts": [{"words": "Write", "native_words": "Ked-", "verb": "Write", "basic": "write", "studied": ""},
				          {"words": "gatto", "native_words": "-edi", "verb": "", "basic": "", "studied": "gatto"},
				          {"words": "%1$d.", "native_words": "%1$d", "verb": "", "basic": "", "studied": ""}]""".formatted(n));
	}

	private String items(String name, int count, IntFunction<String> extra) {
		List<String> forms = List.of("statement", "question", "negative");
		return IntStream.range(0, count).mapToObj(i -> {
			int n = sentence.incrementAndGet();
			return "{\"situation\": \"a test\", \"form\": \"%s\", \"sentence\": \"%s gatto %d.\", \"translation\": \"Kedi %d\", %s}"
				.formatted(forms.get(i % forms.size()), name, n, n, extra.apply(n));
		}).collect(Collectors.joining(", "));
	}

	/** Every sentence comes back as {@code text} and its number in the list. */
	static String translatedBack(AiRequest<?> request, String text) {
		int count = FakeLessons.<List<String>>read(request, "$.sentences").size();
		return JSON.writeValueAsString(
				Map.of("sentences", IntStream.rangeClosed(1, count).mapToObj(i -> text + " " + i).toList()));
	}

	static String approval(AiRequest<?> request) {
		return review(request, Map.of());
	}

	/** @param refused by the number of a sentence: the question that is answered with no */
	static String review(AiRequest<?> request, Map<Integer, String> refused) {
		Map<String, String> questions = read(request, "$.questions");
		Map<String, Double> answers = new LinkedHashMap<>();
		questions.keySet().forEach(id -> answers.put(id, 0.9));
		refused.forEach((number, question) -> answers.replace(question + "_" + number, 0.1));
		return JSON.writeValueAsString(answers);
	}

	static <T> T read(AiRequest<?> request, String path) {
		return JsonPath.read(JSON.writeValueAsString(request.input()), path);
	}

}
