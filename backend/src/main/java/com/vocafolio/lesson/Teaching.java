package com.vocafolio.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

/** The explanation, in the native language; the last two texts may be empty. */
record Teaching(String overview, List<Pattern> patterns, String usageNote, String commonMistake) {

	Teaching {
		patterns = patterns == null ? List.of() : List.copyOf(patterns);
		usageNote = usageNote == null ? "" : usageNote;
		commonMistake = commonMistake == null ? "" : commonMistake;
	}

	record Pattern(String form, String explanation) {
	}

	/** Every filled explanation, a form together with what is said about it. */
	List<String> explanations() {
		List<String> explanations = new ArrayList<>();
		explanations.add(overview);
		patterns.forEach(pattern -> explanations.add(pattern.form() + ": " + pattern.explanation()));
		Stream.of(usageNote, commonMistake).filter(text -> !text.isBlank()).forEach(explanations::add);
		return explanations;
	}

}
