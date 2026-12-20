package com.lingua.lesson;

import java.text.Normalizer;
import java.util.Locale;

final class Sentences {

	private Sentences() {
	}

	/** Equal for sentences that differ only in case, spacing, apostrophe style or the final mark. */
	static String key(String sentence) {
		return Normalizer.normalize(sentence, Normalizer.Form.NFKC)
			.toLowerCase(Locale.ROOT)
			.replace('’', '\'')
			.replace('‘', '\'')
			.strip()
			.replaceAll("[.!?。]+$", "")
			.strip()
			.replaceAll("\\s+", " ");
	}

	static int wordCount(String sentence) {
		return sentence.strip().split("\\s+").length;
	}

}
