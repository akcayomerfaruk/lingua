package com.vocafolio.lesson;

import java.util.List;

/** The explanation, in the native language; the last two texts may be empty. */
record Teaching(String overview, List<Pattern> patterns, String usageNote, String commonMistake) {

	Teaching {
		patterns = patterns == null ? List.of() : List.copyOf(patterns);
		usageNote = usageNote == null ? "" : usageNote;
		commonMistake = commonMistake == null ? "" : commonMistake;
	}

	record Pattern(String form, String explanation) {
	}

}
