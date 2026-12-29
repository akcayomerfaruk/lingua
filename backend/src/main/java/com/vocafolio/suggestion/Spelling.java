package com.vocafolio.suggestion;

/** What the AI says about the spelling of a word or title the user typed. */
final class Spelling {

	private static final int MAX_LENGTH = 200;

	private Spelling() {
	}

	/** The corrected text, or null if it changes nothing but case or spacing or cannot be used. */
	static String correction(String written, String corrected) {
		if (corrected == null || corrected.isBlank() || corrected.length() > MAX_LENGTH
				|| SuggestionCache.normalize(corrected).equals(SuggestionCache.normalize(written))) {
			return null;
		}
		return corrected.strip();
	}

}
