package com.vocafolio.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

enum ImportAction {

	@JsonProperty("create")
	CREATE,

	@JsonProperty("replace")
	REPLACE

}
