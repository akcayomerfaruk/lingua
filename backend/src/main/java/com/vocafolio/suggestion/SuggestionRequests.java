package com.vocafolio.suggestion;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** What the forms send. Nothing here is stored. */
final class SuggestionRequests {

	private SuggestionRequests() {
	}

	record Senses(@NotBlank @Size(max = 200) String term) {
	}

	/** {@code meaning} is the chosen sense in the native language. */
	record Details(@NotBlank @Size(max = 200) String term, @Size(max = 100) String partOfSpeech,
			@NotBlank @Size(max = 4000) String meaning) {
	}

	/** The topic form's current text; the AI only fills what is empty. */
	record Topic(@NotBlank @Size(max = 200) String title, @Size(max = 4000) String description,
			@Pattern(regexp = "A1|A2|B1|B2|C1|C2") String level) {
	}

}
