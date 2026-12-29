package com.vocafolio.listening;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiException;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.ai.Attempts;
import com.vocafolio.common.WordCount;
import com.vocafolio.listening.ListeningState.Material;
import com.vocafolio.listening.ListeningState.Options;
import com.vocafolio.listening.ListeningState.Question;

import org.springframework.stereotype.Component;

/** Writes the texts and questions of listenings. A second AI call checks the questions. */
@Component
class ListeningWriter {

	private static final Duration TIMEOUT = Duration.ofSeconds(45);

	/** How many words are read aloud in a minute, at least and at most. */
	private static final int SLOWEST = 110;

	private static final int FASTEST = 160;

	private static final int USUAL = 175;

	private static final int WORDS_PER_PARAGRAPH = 65;

	record Passage(String title, String passage) {
	}

	record NumberedQuestion(String question, List<String> options, Integer evidenceSentence, Integer answer,
			String explanation, List<String> optionFeedback) {
	}

	record NumberedQuestions(List<NumberedQuestion> questions) {
	}

	record Review(Boolean valid, List<String> issues, List<Edit> edits) {
	}

	record Edit(String field, String text) {
	}

	private final AiAssistant ai;

	ListeningWriter(AiAssistant ai) {
		this.ai = ai;
	}

	/** The learner's own text with questions, or a short text and its questions in one go. */
	Material material(Long userId, String model, ListeningState state) {
		boolean own = !state.inputMaterial.isBlank();
		Map<String, Object> task = new LinkedHashMap<>();
		task.put("context", context(state));
		Options options = state.listeningOptions == null ? new Options(60, "auto", "auto") : state.listeningOptions;
		int minWords = SLOWEST * options.durationSeconds() / 60;
		int maxWords = FASTEST * options.durationSeconds() / 60;
		if (own) {
			task.put("source", state.inputMaterial);
		}
		else {
			addOptions(task, options);
			task.put("min_words", minWords);
			task.put("max_words", maxWords);
		}
		String instruction = own ? ListeningPrompts.OWN_TEXT : ListeningPrompts.MATERIAL;
		return Attempts.twice(task, input -> {
			Material draft = ask(userId, model, own ? "listening_own_text" : "listening_text", instruction, input,
					own ? ListeningSchemas.OWN_TEXT : ListeningSchemas.MATERIAL, Material.class);
			if (own) {
				draft = new Material(draft.title(), state.inputMaterial, draft.questions());
			}
			ListeningRules.checked(draft);
			if (!own) {
				if (ListeningRules.startsWithTitle(draft.title(), draft.passage())) {
					throw new Attempts.Unusable(List.of(ListeningPrompts.TITLE_PROBLEM));
				}
				int words = WordCount.of(draft.title()) + WordCount.of(draft.passage());
				if (words < minWords || words > maxWords) {
					if (input.containsKey("problems_to_fix")) {
						throw ListeningErrors.durationUnmet();
					}
					throw new Attempts.Unusable(List.of("The combined text had %d words. Use %d-%d words."
						.formatted(words, minWords, maxWords)));
				}
			}
			return reviewed(userId, model, instruction, task, draft);
		});
	}

	/** A longer text; its questions are written when its audio has the right length. */
	Material passage(Long userId, String model, ListeningState state) {
		return passage(userId, model, state, null, 0);
	}

	/** @param previous the text that took {@code seconds} to read aloud, which was too short or too long */
	Material passage(Long userId, String model, ListeningState state, Material previous, double seconds) {
		Options options = state.listeningOptions;
		int duration = options.durationSeconds();
		int words = Math.round(duration * USUAL / 60f);
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("context", context(state));
		addOptions(input, options);
		if (previous != null) {
			double factor = Math.clamp(duration / seconds, 0.5, 2.5);
			words = (int) Math.min(duration * 5L,
					Math.round(WordCount.of(ListeningRules.narration(previous)) * factor));
			input.put("previous", previous);
			input.put("previous_seconds", Math.round(seconds));
			input.put("previous_was", seconds < duration ? "too short" : "too long");
		}
		input.put("words", words);
		input.put("paragraphs", Math.max(2, Math.round(words / (float) WORDS_PER_PARAGRAPH)));
		Passage draft = ask(userId, model, previous == null ? "listening_passage" : "listening_passage_length",
				previous == null ? ListeningPrompts.PASSAGE : ListeningPrompts.PASSAGE_AGAIN, input,
				ListeningSchemas.PASSAGE, Passage.class);
		if (ListeningRules.blank(draft.title()) || draft.title().length() > 200 || ListeningRules.blank(draft.passage())
				|| draft.passage().length() > 15000) {
			throw AiException.invalidResponse();
		}
		String passage = ListeningRules.withoutTitle(draft.title(), draft.passage());
		if (passage.isBlank()) {
			throw AiException.invalidResponse();
		}
		return new Material(draft.title().strip(), passage, List.of());
	}

	Material withQuestions(Long userId, String model, ListeningState state) {
		Material material = state.material;
		List<String> sentences = ListeningRules.sentences(material.passage());
		List<Map<String, Object>> numbered = new ArrayList<>();
		for (int i = 0; i < sentences.size(); i++) {
			numbered.add(Map.of("number", i + 1, "text", sentences.get(i)));
		}
		Map<String, Object> task = new LinkedHashMap<>();
		task.put("context", context(state));
		task.put("sentences", numbered);
		return Attempts.twice(task, input -> {
			NumberedQuestions draft = ask(userId, model, "listening_questions", ListeningPrompts.QUESTIONS, input,
					ListeningSchemas.NUMBERED_QUESTIONS, NumberedQuestions.class);
			List<Question> questions = new ArrayList<>();
			for (NumberedQuestion question : Objects.requireNonNullElse(draft.questions(), List.<NumberedQuestion>of())) {
				Integer number = question == null ? null : question.evidenceSentence();
				if (number == null || number < 1 || number > sentences.size()) {
					throw new Attempts.Unusable(List.of(ListeningPrompts.QUESTION_PROBLEM));
				}
				questions.add(new Question(question.question(), question.options(), question.answer(),
						question.explanation(), sentences.get(number - 1), question.optionFeedback()));
			}
			Material complete = ListeningRules.checked(new Material(material.title(), material.passage(), questions));
			return reviewed(userId, model, ListeningPrompts.QUESTIONS, task, complete);
		});
	}

	/** The checking call may correct the wording of explanations; anything else makes the draft unusable. */
	private Material reviewed(Long userId, String model, String instruction, Map<String, Object> task, Material draft) {
		Map<String, String> fields = new LinkedHashMap<>();
		for (int i = 0; i < draft.questions().size(); i++) {
			Question question = draft.questions().get(i);
			fields.put("questions." + i + ".explanation", question.explanation());
			for (int option = 0; option < question.optionFeedback().size(); option++) {
				fields.put("questions." + i + ".option_feedback." + option, question.optionFeedback().get(option));
			}
		}
		Map<String, Object> input = new LinkedHashMap<>();
		// The rules of the audit speak about the context, so it is given in the same place.
		input.put("context", task.get("context"));
		input.put("task_instruction", instruction);
		input.put("task_input", task);
		input.put("draft", draft);
		input.put("native_fields", fields);
		Review review = ask(userId, model, "listening_audit", ListeningPrompts.AUDIT, input, ListeningSchemas.REVIEW,
				Review.class);
		for (Edit edit : Objects.requireNonNullElse(review.edits(), List.<Edit>of())) {
			if (edit == null || !fields.containsKey(edit.field()) || ListeningRules.blank(edit.text())) {
				throw new Attempts.Unusable();
			}
			fields.put(edit.field(), edit.text());
		}
		if (!Boolean.TRUE.equals(review.valid())) {
			throw new Attempts.Unusable(Objects.requireNonNullElse(review.issues(), List.<String>of())
				.stream()
				.filter(issue -> !ListeningRules.blank(issue))
				.toList());
		}
		List<Question> questions = new ArrayList<>();
		for (int i = 0; i < draft.questions().size(); i++) {
			Question question = draft.questions().get(i);
			List<String> feedback = new ArrayList<>();
			for (int option = 0; option < question.optionFeedback().size(); option++) {
				feedback.add(fields.get("questions." + i + ".option_feedback." + option));
			}
			questions.add(new Question(question.question(), question.options(), question.answer(),
					fields.get("questions." + i + ".explanation"), question.evidence(), feedback));
		}
		return new Material(draft.title().strip(), draft.passage(), questions);
	}

	private <T> T ask(Long userId, String model, String operation, String instruction, Map<String, Object> input,
			Map<String, Object> schema, Class<T> type) {
		return ai.generate(userId, new AiRequest<>(operation, model, instruction, input, schema, type, TIMEOUT));
	}

	private static void addOptions(Map<String, Object> input, Options options) {
		input.put("duration_seconds", options.durationSeconds());
		input.put("theme", options.theme());
		input.put("format", options.format());
	}

	private static Map<String, Object> context(ListeningState state) {
		Map<String, Object> context = new LinkedHashMap<>();
		context.put("target", state.targetLanguage);
		context.put("native", state.nativeLanguage);
		if (!state.level.isEmpty()) {
			context.put("level", state.level);
		}
		context.put("topic", state.topic);
		context.put("vocabulary", state.wordContext);
		context.put("grammar_topics", state.topicContext);
		return context;
	}

}
