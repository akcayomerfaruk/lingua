package com.lingua.lesson;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.lingua.ai.AiAssistant;
import com.lingua.ai.AiException;
import com.lingua.ai.AiRequest;
import com.lingua.entry.EntryKind;
import com.lingua.notebook.NotebookInfo;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Lets the AI write lesson material: one call writes, code checks the form, and a second call reads
 * it as an editor. Rejected material goes back once with the problems found.
 */
@Component
class LessonWriter {

	private static final Logger log = LoggerFactory.getLogger(LessonWriter.class);

	private static final int ROUNDS = 2;

	/** Two rounds of both calls stay below the three minutes a browser waits for a lesson. */
	private static final Duration WRITE_TIMEOUT = Duration.ofSeconds(50);

	private static final Duration REVIEW_TIMEOUT = Duration.ofSeconds(35);

	private final AiAssistant ai;

	LessonWriter(AiAssistant ai) {
		this.ai = ai;
	}

	/** What to write about. {@code previousSentences} must not appear again. */
	record Task(NotebookInfo notebook, EntryKind kind, LessonSource source, boolean withTeaching,
			List<String> previousSentences) {
	}

	private record Review(Boolean valid, List<String> issues, List<String> nativeTexts) {
	}

	LessonDraft write(Long userId, String model, Task task) {
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("context", context(task));
		for (int round = 1; round <= ROUNDS; round++) {
			LessonDraft draft = null;
			List<String> problems;
			try {
				draft = generate(userId, model, task, input);
				return review(userId, model, task, DraftCheck.check(draft, task.withTeaching(), task.previousSentences()));
			}
			catch (RejectedDraftException ex) {
				problems = ex.getProblems();
			}
			catch (AiException ex) {
				if (!ex.isInvalidResponse()) {
					throw ex;
				}
				problems = List.of("Return one complete JSON value that follows the schema.");
			}
			log.info("Lesson material rejected in round {} with {} problem(s)", round, problems.size());
			Map<String, Object> repair = new LinkedHashMap<>();
			repair.put("problems", problems);
			repair.put("previous_answer", draft);
			input.put("repair", repair);
		}
		throw AiException.invalidResponse();
	}

	private LessonDraft generate(Long userId, String model, Task task, Map<String, Object> input) {
		return ai.generate(userId, new AiRequest<>(task.withTeaching() ? "write_lesson" : "write_exercises", model,
				LessonPrompts.generation(task.kind(), task.source().partOfSpeech(), task.withTeaching()), input,
				task.withTeaching() ? LessonSchemas.FULL_LESSON : LessonSchemas.EXERCISES_ONLY, LessonDraft.class,
				WRITE_TIMEOUT));
	}

	/** Returns the draft with the editor's corrections to the native-language texts. */
	private LessonDraft review(Long userId, String model, Task task, LessonDraft draft) {
		List<String> texts = draft.nativeTexts();
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("context", context(task));
		input.put("material", draft);
		input.put("native_texts", texts);
		Review review = ai.generate(userId, new AiRequest<>("review_lesson", model, LessonPrompts.REVIEW, input,
				LessonSchemas.review(texts.size()), Review.class, REVIEW_TIMEOUT));

		List<String> issues = review.issues() == null ? List.of() : review.issues();
		if (!Boolean.TRUE.equals(review.valid()) || !issues.isEmpty()) {
			throw new RejectedDraftException(
					issues.isEmpty() ? List.of("The bilingual editor did not approve the material.") : issues);
		}
		List<String> corrected = review.nativeTexts();
		if (corrected == null || corrected.size() != texts.size()
				|| corrected.stream().anyMatch(text -> text == null || text.isBlank())) {
			throw new RejectedDraftException("Give every item a complete native-language text.");
		}
		return draft.withNativeTexts(corrected.stream().map(String::strip).toList());
	}

	private static Map<String, Object> context(Task task) {
		Map<String, Object> context = new LinkedHashMap<>();
		context.put("kind", task.kind());
		context.put("term", task.source().term());
		context.put("saved_meaning", task.source().meaning());
		context.put("part_of_speech", task.source().partOfSpeech());
		context.put("level", task.source().level());
		context.put("target_language", languageName(task.notebook().targetLanguage()));
		context.put("native_language", languageName(task.notebook().nativeLanguage()));
		context.put("previous_sentences", task.previousSentences());
		return context;
	}

	private static String languageName(String code) {
		return Locale.of(code).getDisplayLanguage(Locale.ENGLISH);
	}

}
