package com.vocafolio.lesson;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiException;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.notebook.NotebookInfo;

import org.springframework.stereotype.Component;

/** Judges answers with the AI. */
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
	 * @param answer when writing, already with the capital and the marks of a finished sentence: they are
	 * not judged, and an AI that sees them missing takes them for mistakes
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
					.withoutMarks(answer)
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

	private static Map<String, Object> input(NotebookInfo notebook, Lesson lesson, Exercise exercise) {
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("context", LessonContext.of(notebook, lesson.getKind(), lesson.getSource()));
		input.put("native_sentence", exercise.translation());
		return input;
	}

}
