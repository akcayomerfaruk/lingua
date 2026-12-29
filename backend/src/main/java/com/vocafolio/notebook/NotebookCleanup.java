package com.vocafolio.notebook;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Removes notebooks whose undo period has passed. Undo itself never depends on this job. */
@Component
class NotebookCleanup {

	private static final Logger log = LoggerFactory.getLogger(NotebookCleanup.class);

	private final NotebookService notebooks;

	NotebookCleanup(NotebookService notebooks) {
		this.notebooks = notebooks;
	}

	@Scheduled(cron = "${vocafolio.notebooks.cleanup-cron}")
	void deleteExpired() {
		int deleted = notebooks.deleteExpired();
		if (deleted > 0) {
			log.info("Deleted {} expired notebook(s)", deleted);
		}
	}

}
