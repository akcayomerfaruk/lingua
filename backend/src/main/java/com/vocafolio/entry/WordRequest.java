package com.vocafolio.entry;

import java.util.List;
import java.util.Map;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * The whole word as the form shows it; an update clears every optional field that is missing.
 * Meanings are keyed by language code. {@code version} is required for an update only,
 * {@code studyProgress} if the update changes what a half-finished lesson teaches.
 */
record WordRequest(@NotBlank @Size(max = 200) String term, @NotNull LexicalKind lexicalKind,
		@Size(max = 4000) String phonetic, @Size(max = 4000) String phoneticNative,
		@Size(max = 4000) String pronunciationNoteNative, PartOfSpeech partOfSpeech, Level level,
		@Size(max = 4000) String definitionTarget, @Size(max = 4000) String exampleSentence,
		@Size(max = 4000) String exampleTranslation, @Size(max = 4000) String synonyms,
		@Size(max = 4000) String antonyms, @Size(max = 4000) String wordFamily,
		@NotNull Map<String, @Size(max = 4000) String> meanings, @NotNull List<@NotNull Long> labelIds, Long version,
		ProgressChoice studyProgress) {
}
