package com.lingua.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

enum LexicalKind {

	@JsonProperty("word")
	WORD,

	@JsonProperty("phrase")
	PHRASE

}
