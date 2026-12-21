package com.lingua.practice;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/** What the practice pages receive; the shapes are the Python version's. */
final class PracticeResponses {

	private PracticeResponses() {
	}

	/**
	 * A session as the browser sees it. The id is negative while the session is temporary and
	 * positive in the history; a finished session comes back without content.
	 * @param archiveId the id in the history, only in the answer to finishing with "keep"
	 */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record Session(long id, String mode, String status, int revision, StateView state, boolean hasAudio,
			Instant createdAt, Instant updatedAt, Long archiveId) {
	}

	/**
	 * @param feedbackStale messages were added after the conversation was analysed
	 * @param sound the sentences to read aloud, in shadowing and pronunciation
	 * @param soundReady the parts whose audio is prepared
	 */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record StateView(@JsonUnwrapped PracticeState content, Boolean savedToHistory, String historyTitle,
			Boolean feedbackStale, SoundRules.Sound sound, List<String> soundReady) {

		static final StateView EMPTY = new StateView(null, null, null, null, null, null);

	}

	/** @param messageCount for chats only, which have no {@code wordCount} */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record HistoryItem(long id, String mode, String status, String topic, String title, String level, String excerpt,
			Integer wordCount, Integer messageCount, Instant createdAt, Instant updatedAt) {
	}

	/** A recording; the sound itself is read apart from it. */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record TakeView(long id, String clientId, Instant createdAt, Double duration, boolean silent, String segment,
			String referenceId, SoundDrafts.Analysis analysis) {

		static TakeView of(PracticeTakes.Take take) {
			return new TakeView(take.id(), take.clientId(), take.createdAt(), take.seconds(), take.silent(),
					take.segment(), take.referenceId(), take.analysis());
		}

	}

	record HistoryPage(List<HistoryItem> items, int total, int page, int pageSize) {
	}

}
