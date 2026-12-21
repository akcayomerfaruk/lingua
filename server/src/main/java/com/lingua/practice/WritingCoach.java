package com.lingua.practice;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.lingua.practice.PracticeState.Assignment;
import com.lingua.practice.PracticeState.Feedback;

import org.springframework.stereotype.Component;

/** Sets writing tasks and assesses the learner's text. A second AI call checks each of the two. */
@Component
class WritingCoach {

	private final PracticeAi ai;

	WritingCoach(PracticeAi ai) {
		this.ai = ai;
	}

	Assignment task(Long userId, String model, PracticeState state) {
		Map<String, Object> context = context(state);
		return ai.twice(Map.of("context", context), input -> {
			Assignment task = WritingRules.checked(ai.ask(userId, model, "writing_task", PracticePrompts.TASK, input,
					PracticeSchemas.TASK, Assignment.class));
			PracticeDrafts.Review review = ai.ask(userId, model, "writing_task_review", PracticePrompts.TASK_REVIEW,
					Map.of("context", context, "task", task), PracticeSchemas.REVIEW, PracticeDrafts.Review.class);
			if (!Boolean.TRUE.equals(review.valid())) {
				List<String> issues = WritingRules.texts(review.issues(), 5);
				throw issues.isEmpty() ? new PracticeAi.Unusable() : new PracticeAi.Unusable(issues);
			}
			return task;
		});
	}

	Feedback assess(Long userId, String model, PracticeState state, String text) {
		Map<String, Object> source = source(state);
		source.put("student_text", text);
		return ai.twice(source, input -> {
			PracticeDrafts.WritingFeedback draft = ai.ask(userId, model, "writing_feedback", PracticePrompts.ASSESS,
					input, PracticeSchemas.WRITING_FEEDBACK, PracticeDrafts.WritingFeedback.class);
			WritingRules.checked(draft, text, state.assignment);
			Map<String, Object> review = new LinkedHashMap<>(source);
			review.put("draft", draft);
			PracticeDrafts.WritingFeedback audited = ai.ask(userId, model, "writing_feedback_audit",
					PracticePrompts.ASSESS_AUDIT, review, PracticeSchemas.WRITING_AUDIT,
					PracticeDrafts.WritingFeedback.class);
			if (!Boolean.TRUE.equals(audited.valid())) {
				throw new PracticeAi.Unusable();
			}
			return WritingRules.checked(audited, text, state.assignment);
		});
	}

	String hint(Long userId, String model, PracticeState state) {
		Map<String, Object> source = source(state);
		source.put("draft", state.draft);
		if (state.feedback != null) {
			source.put("feedback", state.feedback);
		}
		return ai.hint(userId, model, "writing_hint", PracticePrompts.WRITING_HINT, source);
	}

	private static Map<String, Object> source(PracticeState state) {
		Map<String, Object> source = new LinkedHashMap<>();
		source.put("context", context(state));
		if (state.assignment != null) {
			source.put("assignment", state.assignment);
		}
		return source;
	}

	/** The learner's own text is judged without a format or level nobody chose. */
	private static Map<String, Object> context(PracticeState state) {
		Map<String, Object> context = new LinkedHashMap<>();
		context.put("target", state.targetLanguage);
		context.put("native", state.nativeLanguage);
		if (!state.level.isEmpty()) {
			context.put("level", state.level);
		}
		context.put("topic", state.topic);
		boolean ownText = state.assignment == null && !state.inputMaterial.isBlank();
		if (state.writingFormat != null && !ownText) {
			context.put("writing_format", state.writingFormat);
		}
		context.put("vocabulary", state.wordContext);
		context.put("grammar_topics", state.topicContext);
		return context;
	}

}
