package com.vocafolio.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

enum LabelScope {

	@JsonProperty("word")
	WORD,

	@JsonProperty("topic")
	TOPIC

}
