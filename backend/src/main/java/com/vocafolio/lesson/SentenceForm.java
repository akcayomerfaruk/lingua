package com.vocafolio.lesson;

import java.util.Arrays;
import java.util.Locale;

import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * The kinds of sentences exercises are made of. The AI names the kind of every sentence, so code can
 * see when too many are alike.
 */
enum SentenceForm {

	@JsonProperty("statement")
	STATEMENT,

	@JsonProperty("question")
	QUESTION,

	@JsonProperty("negative")
	NEGATIVE,

	@JsonProperty("request")
	REQUEST,

	@JsonProperty("past_event")
	PAST_EVENT,

	@JsonProperty("plan")
	PLAN,

	@JsonProperty("habit_or_feeling")
	HABIT_OR_FEELING,

	@JsonProperty("two_clauses")
	TWO_CLAUSES;

	/** How many of the five sentences of a part may be of one kind. */
	static final int MOST_ALIKE = 3;

	static String[] names() {
		return Arrays.stream(values()).map(form -> form.name().toLowerCase(Locale.ROOT)).toArray(String[]::new);
	}

}
