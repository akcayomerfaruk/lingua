package com.vocafolio.notebook;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** The ownership check every module runs before it touches anything inside a notebook. */
@Component
public class NotebookAccess {

	private final NotebookRepository notebooks;

	NotebookAccess(NotebookRepository notebooks) {
		this.notebooks = notebooks;
	}

	/** Fails with 404 if the notebook belongs to someone else or is being deleted. */
	@Transactional(readOnly = true)
	public NotebookInfo require(Long userId, Long notebookId) {
		return notebooks.findActive(notebookId, userId)
			.map(notebook -> new NotebookInfo(notebook.getId(), notebook.getTargetLanguage().getCode(),
					notebook.getNativeLanguage().getCode(),
					notebook.getHelperLanguages().stream().map(Language::getCode).toList()))
			.orElseThrow(NotebookService::notFound);
	}

}
