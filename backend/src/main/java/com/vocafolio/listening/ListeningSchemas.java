package com.vocafolio.listening;

import static com.vocafolio.ai.AnswerSchema.BOOLEAN;
import static com.vocafolio.ai.AnswerSchema.INTEGER;
import static com.vocafolio.ai.AnswerSchema.TEXT;
import static com.vocafolio.ai.AnswerSchema.array;
import static com.vocafolio.ai.AnswerSchema.object;

import java.util.Map;

/** JSON schemas the AI must follow. Field order matters: the model writes in this order. */
final class ListeningSchemas {

	private static final Map<String, Object> QUESTIONS = array(object("question", TEXT, "options", array(TEXT, 2, 5),
			"evidence", TEXT, "answer", INTEGER, "explanation", TEXT, "option_feedback", array(TEXT, 2, 5)),
			ListeningRules.QUESTIONS, ListeningRules.QUESTIONS);

	static final Map<String, Object> PASSAGE = object("title", TEXT, "passage", TEXT);

	static final Map<String, Object> MATERIAL = object("title", TEXT, "passage", TEXT, "questions", QUESTIONS);

	static final Map<String, Object> OWN_TEXT = object("title", TEXT, "questions", QUESTIONS);

	static final Map<String, Object> NUMBERED_QUESTIONS = object("questions",
			array(object("question", TEXT, "options", array(TEXT, 2, 5), "evidence_sentence", INTEGER, "answer", INTEGER,
					"explanation", TEXT, "option_feedback", array(TEXT, 2, 5)), ListeningRules.QUESTIONS,
					ListeningRules.QUESTIONS));

	static final Map<String, Object> REVIEW = object("valid", BOOLEAN, "issues", array(TEXT, 0, 6), "edits",
			array(object("field", TEXT, "text", TEXT), 0, 24));

	private ListeningSchemas() {
	}

}
