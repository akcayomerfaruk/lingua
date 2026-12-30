package com.vocafolio.lesson;

import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/** How likely each question about one sentence is answered with yes. */
record SentenceReview(Map<Question, Double> answers) {

	/** What every sentence is asked. {@code {i}} is its number, the other names come from the entry. */
	enum Question {

		NATURAL_SENTENCE("Would a native speaker of {target} say sentence {i} exactly like this in a real situation?",
				"A native speaker would not say this sentence.", false),

		NATURAL_TRANSLATION(
				"Would a native speaker of {native} say translation {i} exactly like this, with correct spelling and grammar?",
				"The translation is not natural or has a spelling mistake.", false),

		SAME_MEANING(
				"Do sentence {i} and translation {i} say the same, with the same action, people, things, time and negation?",
				"Sentence and translation do not say the same.", true),

		/** Its wording differs between words and structures, see {@link LessonEditor}. */
		STUDIED_RIGHT("", "The studied word or structure is not the right choice here or not used in its saved meaning.",
				true),

		TRANSLATION_LEADS_TO_IT(
				"Does back translation {i} describe the same situation as sentence {i}, with the same relation between the people and things?",
				"The translation naturally leads to another sentence; choose another situation.", false),

		SIMPLE_ENOUGH(
				"Leaving the studied {kind} aside, are the other words of sentence {i} common words that a learner at level {level} knows?",
				"A word beside the studied one is above the level.", false);

		final String text;

		private final String problem;

		private final boolean essential;

		Question(String text, String problem, boolean essential) {
			this.text = text;
			this.problem = problem;
			this.essential = essential;
		}

	}

	SentenceReview {
		answers = Collections.unmodifiableMap(new EnumMap<>(answers));
	}

	/** For the AI that writes the sentence again. */
	List<String> problems() {
		List<String> problems = new ArrayList<>();
		answers.forEach((question, yes) -> {
			if (!LessonEditor.agrees(yes)) {
				problems.add(question.problem);
			}
		});
		return problems;
	}

	/** Not perfect, but it teaches nothing wrong. */
	boolean tolerable() {
		return answers.entrySet().stream().allMatch(answer -> !answer.getKey().essential || LessonEditor.agrees(answer.getValue()));
	}

	double weakest() {
		return Collections.min(answers.values());
	}

}
