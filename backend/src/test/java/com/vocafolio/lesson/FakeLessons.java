package com.vocafolio.lesson;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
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
		ai.answer("write_one_arrange", request -> "{\"arrange\": [" + items("Arrange", 1, "\"accepted\": []") + "]}");
		ai.answer("write_one_write", request -> "{\"write\": [" + items("Write", 1, "\"accepted\": []") + "]}");
		ai.answer("review_lesson", request -> approval(texts(request)));
	}

	String lesson(int examples) {
		return """
				{"teaching": {"overview": "Kısa anlatım", "patterns": [{"form": "il gatto", "explanation": "kedi"}],
				              "usage_note": "", "common_mistake": "Dikkat"},
				 "examples": [%s], %s}""".formatted(items("Example", examples, "\"collocation\": \"il gatto\""),
				exercises());
	}

	String exercises() {
		return "\"arrange\": [%s], \"write\": [%s]".formatted(items("Arrange", 5, "\"accepted\": []"),
				items("Write", 5, "\"accepted\": []"));
	}

	private String items(String name, int count, String extra) {
		return IntStream.range(0, count)
			.map(i -> sentence.incrementAndGet())
			.mapToObj(n -> "{\"sentence\": \"%s gatto %d.\", \"translation\": \"Kedi %d\", %s}".formatted(name, n, n, extra))
			.collect(Collectors.joining(", "));
	}

	static List<String> texts(AiRequest<?> request) {
		return JsonPath.read(JSON.writeValueAsString(request.input()), "$.native_texts");
	}

	static String approval(List<String> texts) {
		return JSON.writeValueAsString(Map.of("valid", true, "issues", List.of(), "native_texts", texts));
	}

	/** Takes meaning, text, meaning, text... */
	static String hint(String... parts) {
		return IntStream.range(0, parts.length / 2)
			.mapToObj(i -> "{\"meaning\": \"%s\", \"text\": \"%s\"}".formatted(parts[2 * i], parts[2 * i + 1]))
			.collect(Collectors.joining(", ", "{\"parts\": [", "]}"));
	}

}
