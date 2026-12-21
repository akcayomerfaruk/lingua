package com.lingua.listening;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

/** What the listening page receives; the shapes are the Python version's. */
final class ListeningResponses {

	static final String MODE = "listening";

	private ListeningResponses() {
	}

	record Session(long id, String mode, String status, int revision, ListeningState state, boolean hasAudio,
			Instant createdAt, Instant updatedAt) {
	}

	/** @param correct null until every question is checked */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record HistoryItem(long id, String mode, String status, String topic, String title, String level, String excerpt,
			int wordCount, int questionCount, Integer correct, boolean hasAudio, double audioDurationSeconds,
			Instant createdAt, Instant updatedAt) {
	}

	record HistoryPage(List<HistoryItem> items, int total, int page, int pageSize) {
	}

}
