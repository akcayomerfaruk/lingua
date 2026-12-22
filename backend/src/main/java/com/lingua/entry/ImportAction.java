package com.lingua.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

enum ImportAction {

	@JsonProperty("create")
	CREATE,

	@JsonProperty("replace")
	REPLACE

}
