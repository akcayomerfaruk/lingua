package com.lingua.practice;

import static com.lingua.ai.AnswerSchema.BOOLEAN;
import static com.lingua.ai.AnswerSchema.INTEGER;
import static com.lingua.ai.AnswerSchema.TEXT;
import static com.lingua.ai.AnswerSchema.array;
import static com.lingua.ai.AnswerSchema.object;
import static com.lingua.ai.AnswerSchema.oneOf;

import java.util.Map;

/** JSON schemas the AI must follow. Field order matters: the model writes in this order. */
final class PracticeSchemas {

	private static final Map<String, Object> TEXTS = array(TEXT, 0, 5);

	private static final Map<String, Object> REQUIREMENTS = array(object("requirement", TEXT, "status",
			oneOf("met", "missing", "uncertain"), "evidence", TEXT, "explanation", TEXT), 0, 8);

	private static final Map<String, Object> CORRECTIONS = array(object("quote", TEXT, "suggestion", TEXT,
			"explanation", TEXT, "kind", oneOf("error", "style")), 0, 3);

	private static final Map<String, Object> EVIDENCE = array(object("message_id", TEXT, "quote", TEXT,
			"explanation", TEXT, "suggestion", TEXT, "kind", oneOf("error", "style", "strength")), 0, 6);

	static final Map<String, Object> TASK = object("title", TEXT, "prompt", TEXT, "audience", TEXT, "purpose", TEXT,
			"guiding_questions", array(TEXT, 2, 3), "min_words", INTEGER, "max_words", INTEGER, "requirements",
			array(TEXT, 1, 8), "length_requirement", TEXT);

	static final Map<String, Object> REVIEW = object("valid", BOOLEAN, "issues", TEXTS);

	static final Map<String, Object> WRITING_FEEDBACK = object("requirements", REQUIREMENTS, "corrections",
			CORRECTIONS, "strengths", TEXTS, "improvements", TEXTS, "summary", TEXT, "revision", TEXT);

	static final Map<String, Object> WRITING_AUDIT = object("requirements", REQUIREMENTS, "corrections", CORRECTIONS,
			"strengths", TEXTS, "improvements", TEXTS, "summary", TEXT, "revision", TEXT, "revision_faithful",
			oneOf("preserved", "changed", "uncertain"), "valid", BOOLEAN);

	static final Map<String, Object> HINT = object("hint", TEXT);

	static final Map<String, Object> REPLY = object("notes", array(object("kind",
			oneOf("minor", "major", "good", "excellent"), "quote", TEXT, "explanation", TEXT, "suggestion", TEXT), 0, 2),
			"reply", TEXT);

	static final Map<String, Object> ANALYSIS = object("title", TEXT, "evidence", EVIDENCE, "strengths", TEXTS,
			"improvements", TEXTS, "summary", TEXT, "next_step", TEXT);

	static final Map<String, Object> ANALYSIS_AUDIT = object("title", TEXT, "evidence", EVIDENCE, "strengths", TEXTS,
			"improvements", TEXTS, "summary", TEXT, "next_step", TEXT, "valid", BOOLEAN);

	private PracticeSchemas() {
	}

}
