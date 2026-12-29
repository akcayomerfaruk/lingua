package com.vocafolio.lesson;

import com.fasterxml.jackson.annotation.JsonProperty;

enum Stage {

	/** Reading the teaching and the examples. */
	@JsonProperty("learn")
	LEARN,

	/** Putting the words of a sentence in order. */
	@JsonProperty("arrange")
	ARRANGE,

	/** Writing whole sentences. */
	@JsonProperty("write")
	WRITE,

	@JsonProperty("done")
	DONE

}
