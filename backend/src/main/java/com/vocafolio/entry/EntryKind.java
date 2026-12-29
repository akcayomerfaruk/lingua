package com.vocafolio.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

public enum EntryKind {

	@JsonProperty("word")
	WORD,

	@JsonProperty("topic")
	TOPIC

}
