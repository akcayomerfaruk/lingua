package com.vocafolio.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

enum LexicalKind {

	@JsonProperty("word")
	WORD,

	@JsonProperty("phrase")
	PHRASE

}
