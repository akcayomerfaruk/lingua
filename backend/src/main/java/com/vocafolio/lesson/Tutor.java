package com.vocafolio.lesson;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiException;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.entry.EntryKind;
import com.vocafolio.notebook.NotebookInfo;

import org.springframework.stereotype.Component;

/** Judges answers and gives hints with the AI. */
@Component
class Tutor {

	private static final int ROUNDS = 2;

	private static final Duration TIMEOUT = Duration.ofSeconds(25);

	private final AiAssistant ai;

	Tutor(AiAssistant ai) {
		this.ai = ai;
	}

	private record Review(Boolean valid, List<String> issues) {
	}

	/**
	 * Criticism is checked by a second call that does not see the reference sentence, so the learner
	 * is not corrected for a detail only the reference has. If the AI keeps contradicting itself, the
	 * answer is uncertain and costs nothing.
	 */
	Judgement judge(Long userId, String model, NotebookInfo notebook, Lesson lesson, Exercise exercise, String answer) {
		Map<String, Object> input = input(notebook, lesson, exercise);
		input.put("reference", exercise.sentence());
		input.put("task", lesson.getAttempt().stage());
		input.put("answer", answer);
		for (int round = 1; round <= ROUNDS; round++) {
			Judgement judgement = null;
			List<String> problems = List.of("checks, issues and verdict must be complete and agree with each other.");
			try {
				judgement = ai
					.generate(userId, new AiRequest<>("judge_answer", model, LessonPrompts.JUDGE, input,
							LessonSchemas.JUDGEMENT, Judgement.class, TIMEOUT))
					.withSpellingPolicy();
				if (judgement.inOtherLanguage()) {
					return Judgement.otherLanguage();
				}
				if (judgement.consistent()) {
					problems = criticises(judgement)
							? review(userId, model, notebook, lesson, exercise, answer, judgement) : List.of();
				}
			}
			catch (AiException ex) {
				if (!ex.isInvalidResponse()) {
					throw ex;
				}
			}
			if (problems.isEmpty()) {
				return judgement;
			}
			Map<String, Object> repair = new LinkedHashMap<>();
			repair.put("problems", problems);
			repair.put("previous_answer", judgement);
			input.put("repair", repair);
		}
		return Judgement.uncertain();
	}

	private static boolean criticises(Judgement judgement) {
		return judgement.verdict() == Judgement.Verdict.TRY_AGAIN
				|| (judgement.verdict().accepted() && !judgement.corrected().isEmpty());
	}

	private List<String> review(Long userId, String model, NotebookInfo notebook, Lesson lesson, Exercise exercise,
			String answer, Judgement judgement) {
		Map<String, Object> input = input(notebook, lesson, exercise);
		input.put("answer", answer);
		input.put("feedback", judgement.withSuggestions(List.of()));
		Review review = ai.generate(userId, new AiRequest<>("review_judgement", model, LessonPrompts.JUDGEMENT_REVIEW,
				input, LessonSchemas.JUDGEMENT_REVIEW, Review.class, TIMEOUT));
		List<String> issues = review.issues() == null ? List.of() : review.issues();
		return Boolean.TRUE.equals(review.valid()) || !issues.isEmpty() ? issues
				: List.of("The feedback is not justified by the native sentence.");
	}

	Hint hint(Long userId, String model, NotebookInfo notebook, Lesson lesson, Exercise exercise) {
		Map<String, Object> input = input(notebook, lesson, exercise);
		input.put("target_sentence", exercise.sentence());
		for (int round = 1; round <= ROUNDS; round++) {
			Hint hint = ai.generate(userId, new AiRequest<>("write_hint", model, LessonPrompts.HINT, input,
					LessonSchemas.HINT, Hint.class, TIMEOUT));
			if (usable(hint, lesson, exercise)) {
				return hint;
			}
			input.put("repair", "The parts were incomplete or not in the order of the target sentence, had no ____, "
					+ "or gave away the studied word.");
		}
		throw AiException.invalidResponse();
	}

	private static boolean usable(Hint hint, Lesson lesson, Exercise exercise) {
		if (hint.parts().size() < 2
				|| hint.parts().stream().anyMatch(part -> blank(part.meaning()) || blank(part.text()))
				|| hint.closed().isEmpty() || hint.parts().stream().noneMatch(Hint.Part::hasGap)) {
			return false;
		}
		List<String> texts = hint.parts().stream().map(Hint.Part::text).toList();
		// The title of a topic is a description, so only the prompt can keep a structure out.
		return Sentences.inOrder(texts, exercise.sentence()) && !exercise.isGivenAwayBy(String.join(" ", texts))
				&& (lesson.getKind() != EntryKind.WORD
						|| !Sentences.containsInOrder(String.join(" ", texts), lesson.getSource().term()));
	}

	private static boolean blank(String text) {
		return text == null || text.isBlank();
	}

	private static Map<String, Object> input(NotebookInfo notebook, Lesson lesson, Exercise exercise) {
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("context", LessonContext.of(notebook, lesson.getKind(), lesson.getSource()));
		input.put("native_sentence", exercise.translation());
		return input;
	}

}
