package com.vocafolio.practice;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.vocafolio.ai.AiAssistant;

/** What the practice pages receive. */
final class PracticeResponses {

	private PracticeResponses() {
	}

	/**
	 * A session as the browser sees it. The id is negative while a sound practice is temporary and
	 * positive otherwise; a session that was just finished comes back without content.
	 * @param archiveId the id in the history, only in the answer to finishing and only if it was kept
	 */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record Session(long id, String mode, String status, int revision, StateView state, boolean hasAudio,
			Instant createdAt, Instant updatedAt, Long archiveId) {
	}

	/**
	 * @param savedToHistory the learner finds it in the history, finished or not
	 * @param historyTitle only once it is finished
	 * @param feedbackStale messages were added after the conversation was analysed
	 * @param sound the sentences to read aloud, in shadowing and pronunciation
	 * @param soundReady the parts whose audio is prepared
	 */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record StateView(@JsonUnwrapped PracticeState content, Boolean savedToHistory, String historyTitle,
			Boolean feedbackStale, SoundRules.Sound sound, List<String> soundReady) {

		static final StateView EMPTY = new StateView(null, null, null, null, null, null);

	}

	/**
	 * @param messageCount for chats only
	 * @param speakingDurationMs for live conversations only, if it was measured
	 */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record HistoryItem(long id, String mode, String status, String topic, String title, String level, String excerpt,
			Integer wordCount, Integer messageCount, Integer speakingDurationMs, Instant createdAt, Instant updatedAt) {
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

	/**
	 * What the browser needs to connect to the provider itself.
	 * @param token valid for one connection, which must begin within a minute
	 * @param hasHistory the conversation goes on instead of beginning
	 */
	record LiveToken(String token, String model, boolean hasHistory, LiveConfig config) {

		static LiveToken of(AiAssistant.Live live, boolean hasHistory, String instruction) {
			return new LiveToken(live.token(), live.model(), hasHistory,
					new LiveConfig(new Instruction(List.of(new Part(instruction)))));
		}

	}

	/** Named the way the provider's own browser client expects it. */
	record LiveConfig(@JsonProperty("systemInstruction") Instruction systemInstruction) {
	}

	record Instruction(List<Part> parts) {
	}

	record Part(String text) {
	}

	record HistoryPage(List<HistoryItem> items, int total, int page, int pageSize) {
	}

}
