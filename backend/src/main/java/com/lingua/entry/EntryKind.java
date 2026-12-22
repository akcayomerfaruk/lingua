package com.lingua.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

public enum EntryKind {

	@JsonProperty("word")
	WORD,

	@JsonProperty("topic")
	TOPIC

}
