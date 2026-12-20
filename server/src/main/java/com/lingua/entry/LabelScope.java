package com.lingua.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

enum LabelScope {

	@JsonProperty("word")
	WORD,

	@JsonProperty("topic")
	TOPIC

}
