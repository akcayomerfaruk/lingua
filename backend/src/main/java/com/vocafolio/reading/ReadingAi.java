package com.vocafolio.reading;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.BiFunction;
import java.util.function.Consumer;
import java.util.function.Function;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiException;
import com.vocafolio.ai.AiRequest;

import org.springframework.stereotype.Component;

/**
 * Asks the AI for reading drafts and has each one audited by a second call before it is used.
 * A rejected draft is written again at most once. Holds no database connection.
 */
@Component
class ReadingAi {

	private static final Duration AUDIT_TIMEOUT = Duration.ofSeconds(30);

	private final AiAssistant ai;

	ReadingAi(AiAssistant ai) {
		this.ai = ai;
	}

	/**
	 * One kind of draft: what to ask, and how to check and proofread the answer.
	 * @param check throws {@link DraftProblem} for a draft that breaks a rule
	 * @param nativeFields the native-language texts the audit may correct, by field name
	 * @param edit puts corrected texts back into a draft
	 * @param turkish whether the native language is Turkish, whose letters are checked
	 */
	record Task<T>(String operation, String instruction, Map<String, Object> input, Map<String, Object> schema,
			Class<T> type, Duration timeout, Consumer<T> check, Function<T, Map<String, String>> nativeFields,
			BiFunction<T, Map<String, String>, T> edit, boolean turkish) {

		AiRequest<T> request(List<String> problems) {
			Map<String, Object> data = new LinkedHashMap<>(input);
			if (!problems.isEmpty()) {
				data.put("problems_to_fix", problems);
			}
			return new AiRequest<>(operation, null, instruction, data, schema, type, timeout);
		}

	}

	/** A single call without an audit, for small answers such as a sense comparison. */
	<T> T ask(Long userId, String operation, String instruction, Map<String, Object> input,
			Map<String, Object> schema, Class<T> type, Duration timeout) {
		return ai.generate(userId, new AiRequest<>(operation, null, instruction, input, schema, type, timeout));
	}

	<T> T reviewed(Long userId, Task<T> task) {
		return reviewed(userId, task, null, 2);
	}

	/**
	 * @param initial a draft already written, audited in the first attempt instead of a new one
	 * @param attempts 1 or 2
	 */
	<T> T reviewed(Long userId, Task<T> task, T initial, int attempts) {
		List<String> problems = List.of();
		for (int attempt = 0; attempt < attempts; attempt++) {
			T draft;
			try {
				draft = attempt == 0 && initial != null ? initial : ai.generate(userId, task.request(problems));
				task.check().accept(draft);
			}
			catch (DraftProblem problem) {
				if (attempt > 0) {
					throw AiException.invalidResponse();
				}
				problems = List.of(problem.issue());
				continue;
			}
			catch (AiException ex) {
				if (!ex.isInvalidResponse() || attempt > 0) {
					throw ex;
				}
				problems = List.of(ReadingPrompts.SCHEMA_PROBLEM);
				continue;
			}

			Map<String, String> fields = task.nativeFields().apply(draft);
			Drafts.Review review = audit(userId, task, draft, fields);
			Map<String, String> edits = new LinkedHashMap<>();
			for (Drafts.Edit edit : review.edits() == null ? List.<Drafts.Edit>of() : review.edits()) {
				if (edit == null || !fields.containsKey(edit.field()) || edit.text() == null || edit.text().isBlank()) {
					throw AiException.invalidResponse();
				}
				edits.put(edit.field(), edit.text());
			}
			if (!edits.isEmpty()) {
				draft = task.edit().apply(draft, edits);
			}
			try {
				task.check().accept(draft);
			}
			catch (DraftProblem | AiException ex) {
				if (ex instanceof AiException failure && !failure.isInvalidResponse()) {
					throw failure;
				}
				problems = List.of(ReadingPrompts.EDIT_PROBLEM);
				continue;
			}

			boolean valid = Boolean.TRUE.equals(review.valid());
			List<String> issues = new ArrayList<>(review.issues() == null ? List.of() : review.issues());
			issues.removeIf(issue -> issue == null || issue.isBlank());
			if (task.turkish()
					&& ReadingRules.turkishInAscii(String.join(" ", task.nativeFields().apply(draft).values()))) {
				valid = false;
				issues.add(ReadingPrompts.TURKISH_PROBLEM);
			}
			if (valid) {
				return draft;
			}
			problems = issues.isEmpty() ? List.of(ReadingPrompts.UNSOUND) : List.copyOf(issues);
		}
		throw AiException.invalidResponse();
	}

	private <T> Drafts.Review audit(Long userId, Task<T> task, T draft, Map<String, String> fields) {
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("task_instruction", task.instruction());
		input.put("task_input", task.input());
		input.put("draft", draft);
		input.put("native_fields", fields);
		return ai.generate(userId, new AiRequest<>("reading_audit", null, ReadingPrompts.AUDIT, input,
				ReadingSchemas.REVIEW, Drafts.Review.class, AUDIT_TIMEOUT));
	}

}
