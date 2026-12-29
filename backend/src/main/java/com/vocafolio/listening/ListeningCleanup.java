package com.vocafolio.listening;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Deletes listenings whose preparation was given up. */
@Component
class ListeningCleanup {

	private static final Logger log = LoggerFactory.getLogger(ListeningCleanup.class);

	private final Listenings listenings;

	ListeningCleanup(Listenings listenings) {
		this.listenings = listenings;
	}

	@Scheduled(cron = "${vocafolio.listening.cleanup-cron}")
	void deleteAbandoned() {
		int deleted = listenings.deleteAbandoned();
		if (deleted > 0) {
			log.info("Deleted {} abandoned listening(s)", deleted);
		}
	}

}
