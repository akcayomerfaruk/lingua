package com.vocafolio.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

enum PartOfSpeech {

	@JsonProperty("noun")
	NOUN,

	@JsonProperty("verb")
	VERB,

	@JsonProperty("adjective")
	ADJECTIVE,

	@JsonProperty("adverb")
	ADVERB,

	@JsonProperty("pronoun")
	PRONOUN,

	@JsonProperty("preposition")
	PREPOSITION,

	@JsonProperty("conjunction")
	CONJUNCTION,

	@JsonProperty("interjection")
	INTERJECTION,

	@JsonProperty("article")
	ARTICLE,

	@JsonProperty("numeral")
	NUMERAL

}
