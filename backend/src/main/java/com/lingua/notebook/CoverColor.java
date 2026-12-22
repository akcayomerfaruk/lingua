package com.lingua.notebook;

import com.fasterxml.jackson.annotation.JsonProperty;

enum CoverColor {

	@JsonProperty("sage")
	SAGE,

	@JsonProperty("sand")
	SAND,

	@JsonProperty("blue")
	BLUE,

	@JsonProperty("clay")
	CLAY

}
