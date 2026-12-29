package com.vocafolio.reading;

import java.util.List;
import java.util.Map;

/** What the AI answers. Any field may be missing; the rules check them before use. */
final class Drafts {

	private Drafts() {
	}

	record Passage(String title, String passage) {
	}

	record Questions(List<Question> questions) {
	}

	/** {@code answer} is the index of the right option; {@code evidence} is quoted from the text. */
	record Question(String question, List<String> options, Integer answer, String explanation, String evidence) {

		Question withExplanation(String text) {
			return new Question(question, options, answer, text, evidence);
		}

	}

	/**
	 * The explanation of a selection, and the entry it would make when {@code reliable}.
	 * @param otherMeanings wrong meanings the learner may choose between before seeing the right one
	 */
	record Analysis(String explanation, String kind, Boolean reliable, String term, String meaning,
			String partOfSpeech, String level, String description, String example, String translation,
			Map<String, String> meanings, String usage, String reason, List<String> otherMeanings) {

		boolean isReliable() {
			return Boolean.TRUE.equals(reliable);
		}

	}

	record Review(Boolean valid, List<String> issues, List<Edit> edits) {
	}

	/** {@code field} names one of the native-language fields the audit was given. */
	record Edit(String field, String text) {
	}

	record SenseMatch(Long existingId) {
	}

	record Meanings(Map<String, String> meanings) {
	}

}
