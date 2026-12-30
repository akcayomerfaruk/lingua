package com.vocafolio.lesson;

import java.util.List;

/**
 * An example or an exercise as the AI writes it. The situation and the form come first and are not
 * saved: they make the AI think of something real before it writes. Fields not asked for are null or empty.
 */
record DraftSentence(String situation, SentenceForm form, String sentence, String translation, String collocation,
		List<SentencePart> parts, List<String> accepted) {

	DraftSentence {
		parts = parts == null ? List.of() : List.copyOf(PartsCheck.joined(parts));
		accepted = accepted == null ? List.of() : List.copyOf(accepted);
	}

	DraftSentence withTranslation(String translation) {
		return new DraftSentence(situation, form, sentence, translation, collocation, parts, accepted);
	}

	DraftSentence withParts(List<SentencePart> parts) {
		return new DraftSentence(situation, form, sentence, translation, collocation, parts, accepted);
	}

	DraftSentence withAccepted(List<String> accepted) {
		return new DraftSentence(situation, form, sentence, translation, collocation, parts, accepted);
	}

	Example example() {
		return new Example(sentence.strip(), translation.strip(), collocation.strip());
	}

	Exercise exercise() {
		return new Exercise(sentence.strip(), translation.strip(), parts, accepted);
	}

}
