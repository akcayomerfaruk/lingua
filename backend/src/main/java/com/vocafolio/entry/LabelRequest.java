package com.vocafolio.entry;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

record LabelRequest(@NotBlank @Size(max = 100) String name,
		@Pattern(regexp = LabelRequest.COLOR, message = LabelRequest.COLOR_MESSAGE) String color) {

	static final String COLOR = "#[0-9a-fA-F]{6}";

	static final String COLOR_MESSAGE = "must look like #22c55e";

}
