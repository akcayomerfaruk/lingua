package com.vocafolio.practice;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Deletes sessions that are not in the history and whose time is over. */
@Component
class PracticeCleanup {

	private static final Logger log = LoggerFactory.getLogger(PracticeCleanup.class);

	private final PracticeSessions sessions;

	PracticeCleanup(PracticeSessions sessions) {
		this.sessions = sessions;
	}

	@Scheduled(cron = "${vocafolio.practice.cleanup-cron}")
	void deleteExpired() {
		int deleted = sessions.deleteExpired();
		if (deleted > 0) {
			log.info("Deleted {} expired practice session(s)", deleted);
		}
	}

}
