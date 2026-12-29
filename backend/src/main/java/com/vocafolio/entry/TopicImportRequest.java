package com.vocafolio.entry;

import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

record TopicImportRequest(@NotNull @Size(max = 2000) List<@NotNull Row> rows) {

	/** Labels are given by name and created if they do not exist yet. */
	record Row(@NotBlank @Size(max = 200) String title, @Size(max = 4000) String description, Level level,
			@NotNull List<@NotBlank @Size(max = 100) String> labels) {
	}

}
