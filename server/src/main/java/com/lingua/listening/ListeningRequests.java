package com.lingua.listening;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** What the listening page sends; the field names are the Python version's. */
final class ListeningRequests {

	private static final String SELECTION = "auto|manual|none";

	private ListeningRequests() {
	}

	/**
	 * Every field may be missing.
	 * @param material the learner's own text; without it the AI writes one
	 * @param listeningTitle a title for the own text
	 */
	record Create(@Pattern(regexp = "|auto|A1|A2|B1|B2|C1|C2") String level,
			@Pattern(regexp = "free|notebook|selected") String source,
			@Pattern(regexp = SELECTION) String wordSelection, @Pattern(regexp = SELECTION) String topicSelection,
			@Size(max = 20) List<@NotNull Long> wordIds, @Size(max = 5) List<@NotNull Long> topicIds,
			@Size(max = 500) String topic, @Size(max = 15000) String material,
			@Size(max = 200) String listeningTitle, @Valid Options listeningOptions) {
	}

	record Options(@NotNull @Min(30) @Max(300) Integer durationSeconds,
			@NotNull @Pattern(regexp = "auto|daily|science|fantasy|sport|cinema") String theme,
			@NotNull @Pattern(regexp = "auto|story|article|news|dialogue|informative") String format) {
	}

	/**
	 * One step.
	 * @param revision the revision the browser knows; an older one is rejected
	 * @param questionIndex with {@code optionIndex}, for checking one answer
	 * @param selections one chosen option per question, null where none is chosen
	 * @param position the place in the audio, in seconds
	 */
	record Action(@NotNull @Min(0) Integer revision,
			@NotNull @Pattern(regexp = "generate|listening_questions|listening_answer|listening_progress") String action,
			@Min(0) @Max(9) Integer questionIndex, @Min(0) @Max(9) Integer optionIndex,
			@Size(max = 10) List<Integer> selections, @DecimalMin("0") @DecimalMax("7200") Double position,
			@DecimalMin("0.25") @DecimalMax("4") Double speed) {
	}

}
