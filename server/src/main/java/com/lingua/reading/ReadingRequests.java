package com.lingua.reading;

import java.util.List;
import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** What the reading page sends; the field names are the Python version's. */
final class ReadingRequests {

	private static final String LEVEL = "A1|A2|B1|B2|C1|C2";

	private static final String SELECTION = "auto|manual|none";

	private ReadingRequests() {
	}

	/**
	 * A text to write. {@code source} free uses no notebook entries; notebook takes them at random
	 * unless a selection says otherwise; selected uses the given ids.
	 */
	record Passage(@Pattern(regexp = "auto|" + LEVEL) String level,
			@Pattern(regexp = "tiny|short|medium|long|extended") String length,
			@Pattern(regexp = "auto|daily|science|fantasy|sport|cinema") String theme,
			@Pattern(regexp = "auto|story|article|news|dialogue|informative") String format,
			@Pattern(regexp = "free|notebook|selected") String source, @Size(max = 500) String topic,
			@Pattern(regexp = SELECTION) String wordSelection, @Pattern(regexp = SELECTION) String topicSelection,
			@Size(max = 20) List<@NotNull Long> wordIds, @Size(max = 5) List<@NotNull Long> topicIds) {
	}

	record Text(@NotBlank @Size(max = 15000) String passage) {
	}

	/** A ready text and its questions, kept under the browser's {@code runId}. */
	record Archive(@NotNull UUID runId, @NotBlank @Size(max = 15000) String passage,
			@NotNull @Pattern(regexp = "generate|own") String source, @Size(max = 200) String title,
			@Pattern(regexp = LEVEL) String level, @NotBlank @Size(max = 140000) String questionToken) {
	}

	/** Four questions with up to five options each; the reading itself knows how many it has. */
	record Answer(@NotNull @Min(0) @Max(3) Integer index, @NotNull @Min(0) @Max(4) Integer option) {
	}

	/** {@code start} and {@code end} count characters as code points; {@code kind} may be null. */
	record Selection(@NotBlank @Size(max = 15000) String passage, @NotBlank @Size(max = 500) String selection,
			@NotNull @Min(0) Integer start, @NotNull @Min(1) Integer end,
			@Pattern(regexp = "word|phrase|topic") String kind) {
	}

	record Prepare(@NotBlank @Size(max = 60000) String token) {
	}

	record Revision(@NotBlank @Size(max = 60000) String token, @NotBlank @Size(max = 200) String term,
			@NotBlank @Size(max = 1500) String meaning, @Size(max = 4000) String description,
			@NotNull @Pattern(regexp = LEVEL) String level) {
	}

	record Save(@NotNull @Size(min = 1, max = 50) List<@NotBlank @Size(max = 60000) String> tokens) {
	}

}
