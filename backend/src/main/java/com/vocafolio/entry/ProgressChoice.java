package com.vocafolio.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

/** What happens to a half-finished lesson when its word or topic is edited. */
public enum ProgressChoice {

	@JsonProperty("preserve")
	PRESERVE,

	@JsonProperty("reset")
	RESET

}
