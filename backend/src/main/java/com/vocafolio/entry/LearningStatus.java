package com.vocafolio.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

enum LearningStatus {

	@JsonProperty("new")
	NEW,

	@JsonProperty("learning")
	LEARNING,

	@JsonProperty("reviewing")
	REVIEWING,

	@JsonProperty("learned")
	LEARNED

}
