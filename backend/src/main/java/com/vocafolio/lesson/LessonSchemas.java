package com.vocafolio.lesson;

import static com.vocafolio.ai.AnswerSchema.BOOLEAN;
import static com.vocafolio.ai.AnswerSchema.TEXT;
import static com.vocafolio.ai.AnswerSchema.array;
import static com.vocafolio.ai.AnswerSchema.object;
import static com.vocafolio.ai.AnswerSchema.oneOf;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** JSON schemas the AI must follow. Field order matters: the model writes in this order. */
final class LessonSchemas {

	private static final Map<String, Object> FORM = oneOf(SentenceForm.names());

	private static final Map<String, Object> EXAMPLE = object("situation", TEXT, "sentence", TEXT, "translation", TEXT,
			"collocation", TEXT);

	private static final Map<String, Object> ARRANGE = object("situation", TEXT, "form", FORM, "sentence", TEXT,
			"translation", TEXT, "accepted", array(TEXT));

	private static final Map<String, Object> WRITE = object("situation", TEXT, "form", FORM, "sentence", TEXT,
			"translation", TEXT, "parts",
			array(object("words", TEXT, "native_words", TEXT, "verb", TEXT, "basic", TEXT, "studied", TEXT)));

	private static final Map<String, Object> TEACHING = object("overview", TEXT, "patterns",
			array(object("form", TEXT, "explanation", TEXT), 1, DraftCheck.MAX_PATTERNS), "usage_note", TEXT,
			"common_mistake", TEXT);

	/** Checks and issues come first, so the verdict follows from them. */
	static final Map<String, Object> JUDGEMENT = object("checks",
			object("language", oneOf("target", "other"), "meaning",
					oneOf("complete", "incomplete", "different", "uncertain"), "grammar",
					oneOf("correct", "minor_error", "incorrect", "uncertain"), "focus",
					oneOf("met", "missing", "uncertain"), "mistake", oneOf("none", "small", "several", "serious")),
			"issues",
			array(object("kind", oneOf("meaning", "grammar", "spelling", "focus"), "severity", oneOf("note", "error"),
					"original", TEXT, "replacement", TEXT, "explanation", TEXT), 0, 5),
			"verdict", oneOf("correct", "valid_alternative", "try_again", "uncertain"), "explanation", TEXT,
			"corrected", TEXT, "retry_hint", TEXT, "suggestions",
			array(object("kind", oneOf("word", "topic"), "name", TEXT, "quote", TEXT), 0, 2));

	static final Map<String, Object> JUDGEMENT_REVIEW = object("valid", BOOLEAN, "issues", array(TEXT, 0, 5));

	private LessonSchemas() {
	}

	static Map<String, Object> draft(Amount amount) {
		List<Object> fields = new ArrayList<>();
		if (amount.teaching()) {
			fields.addAll(List.of("teaching", TEACHING));
		}
		if (amount.examples() > 0) {
			fields.addAll(List.of("examples", array(EXAMPLE, amount.examples(), amount.examples())));
		}
		if (amount.arrange() > 0) {
			fields.addAll(List.of("arrange", array(ARRANGE, amount.arrange(), amount.arrange())));
		}
		if (amount.write() > 0) {
			fields.addAll(List.of("write", array(WRITE, amount.write(), amount.write())));
		}
		return object(fields.toArray());
	}

	static Map<String, Object> backTranslation(int sentences) {
		return object("sentences", array(TEXT, sentences, sentences));
	}

}
