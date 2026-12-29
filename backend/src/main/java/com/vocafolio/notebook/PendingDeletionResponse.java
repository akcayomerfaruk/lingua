package com.vocafolio.notebook;

import java.time.Instant;

record PendingDeletionResponse(NotebookResponse notebook, Instant expiresAt) {

	static PendingDeletionResponse of(Notebook notebook) {
		return new PendingDeletionResponse(NotebookResponse.of(notebook), notebook.getDeleteAfter());
	}

}
