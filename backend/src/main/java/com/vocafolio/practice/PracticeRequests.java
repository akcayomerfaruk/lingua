package com.vocafolio.practice;

import java.time.Instant;
import java.util.List;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** What the browser sends. */
final class PracticeRequests {

	private static final String SELECTION = "auto|manual|none";

	private PracticeRequests() {
	}

	/**
	 * Every field but the mode may be missing.
	 * @param level empty means auto
	 * @param material a text to start from: the draft of a writing, the subject of a
	 * conversation, or what is read aloud
	 * @param parentId a shadowing whose text and audio a pronunciation takes over, or the reverse
	 */
	record Create(@NotNull @Pattern(regexp = "writing|chat|speaking|shadowing|pronunciation") String mode,
			@Pattern(regexp = "|auto|A1|A2|B1|B2|C1|C2") String level,
			@Pattern(regexp = "free|notebook|selected") String source,
			@Pattern(regexp = SELECTION) String wordSelection, @Pattern(regexp = SELECTION) String topicSelection,
			@Size(max = 20) List<@NotNull Long> wordIds, @Size(max = 5) List<@NotNull Long> topicIds,
			@Pattern(regexp = "essay|article|journal|letter|opinion") String writingFormat,
			@Size(max = 500) String topic, @Size(max = 15000) String material,
			@Pattern(regexp = "sounds|stress|rhythm") String soundFocus, @Size(max = 120) String soundTarget,
			Long parentId) {
	}

	/**
	 * One step in a session.
	 * @param requestId the same for a repeated request, which is then carried out only once
	 * @param revision the revision the browser knows; an older one is rejected
	 * @param text null if the action needs none
	 * @param messageId the recognised sentence that is stored or corrected; the fields up to {@code model}
	 * describe it
	 * @param sequence its place in the conversation
	 * @param messageRevision higher when the browser sends a sentence again with changes
	 * @param speakingDurationMs how long the learner spoke so far, sent with every sentence and with finishing
	 */
	record Action(@NotBlank @Size(max = 100) String requestId, @NotNull @Min(0) Integer revision,
			@NotNull @Pattern(regexp = "draft|generate|message|hint|evaluate|transcript|revise_transcript|finish|archive_finish") String action,
			@Size(max = 20000) String text, @Size(min = 1, max = 100) String messageId,
			@Min(0) @Max(1_000_000) Integer sequence, @Pattern(regexp = "user|assistant") String role,
			@Min(1) @Max(1_000_000) Integer messageRevision, @Pattern(regexp = "final|partial") String transcriptStatus,
			Boolean interrupted, Instant capturedAt, @Size(max = 100) String model,
			@Min(0) @Max(86_400_000) Integer speakingDurationMs) {
	}

	/** {@code start} and {@code end} count the characters of the message as code points. */
	record Selection(@NotBlank @Size(max = 100) String messageId, @NotBlank @Size(max = 500) String selection,
			@NotNull @Min(0) Integer start, @NotNull @Min(1) Integer end) {
	}

}
