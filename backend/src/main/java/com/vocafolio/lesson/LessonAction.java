package com.vocafolio.lesson;

import com.fasterxml.jackson.annotation.JsonProperty;

enum LessonAction {

	/** Starts the exercises, goes on after a result, and replaces a wrong or revealed question. */
	@JsonProperty("next")
	NEXT,

	@JsonProperty("answer")
	ANSWER,

	@JsonProperty("hint")
	HINT,

	/** Shows the solution; the question then counts for nothing. */
	@JsonProperty("reveal")
	REVEAL,

	/** Goes back to the teaching and repeats the same questions from zero. */
	@JsonProperty("restart")
	RESTART

}
