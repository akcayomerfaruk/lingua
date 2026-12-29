package com.vocafolio.notebook;

import java.util.List;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Languages are given by code, for example "it". */
record CreateNotebookRequest(@NotNull String targetLanguage, @NotNull String nativeLanguage,
		@Size(max = 3) List<@NotNull String> helperLanguages, CoverColor color) {

	CreateNotebookRequest {
		helperLanguages = helperLanguages == null ? List.of() : helperLanguages;
		color = color == null ? CoverColor.SAGE : color;
	}

}
