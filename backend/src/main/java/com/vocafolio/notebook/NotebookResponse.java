package com.vocafolio.notebook;

import java.time.Instant;
import java.util.List;

record NotebookResponse(Long id, LanguageResponse targetLanguage, LanguageResponse nativeLanguage,
		List<LanguageResponse> helperLanguages, CoverColor color, Instant createdAt) {

	static NotebookResponse of(Notebook notebook) {
		return new NotebookResponse(notebook.getId(), LanguageResponse.of(notebook.getTargetLanguage()),
				LanguageResponse.of(notebook.getNativeLanguage()),
				notebook.getHelperLanguages().stream().map(LanguageResponse::of).toList(), notebook.getColor(),
				notebook.getCreatedAt());
	}

}
