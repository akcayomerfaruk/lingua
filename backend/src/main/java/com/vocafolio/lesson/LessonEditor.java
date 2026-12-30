package com.vocafolio.lesson;

import java.time.Duration;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiException;
import com.vocafolio.ai.DecisionRequest;
import com.vocafolio.entry.EntryKind;
import com.vocafolio.notebook.NotebookInfo;

import org.springframework.stereotype.Component;

/**
 * Checks lesson material with yes/no questions, the same for every sentence. The model that answers
 * them did not write the material, says how sure it is, and has a quota of its own.
 */
@Component
class LessonEditor {

	private static final double YES = 0.5;

	private static final String LEVEL = "A2";

	private final AiAssistant ai;

	LessonEditor(AiAssistant ai) {
		this.ai = ai;
	}

	/**
	 * @param untrue explanations that say something wrong
	 * @param misspelled explanations with a language mistake
	 * @param orders for each sentence the accepted orders that are right
	 */
	record Review(List<String> untrue, List<String> misspelled, List<SentenceReview> sentences,
			List<List<String>> orders) {
	}

	static boolean agrees(double yes) {
		return yes >= YES;
	}

	/**
	 * @param teaching null if it need not be checked
	 * @param back what each translation led to, see {@link LessonWriter}
	 */
	Review review(NotebookInfo notebook, EntryKind kind, LessonSource source, Teaching teaching,
			List<DraftSentence> sentences, List<String> back, Duration timeout) {
		String target = LessonContext.languageName(notebook.targetLanguage());
		String mother = LessonContext.languageName(notebook.nativeLanguage());
		String studied = kind == EntryKind.WORD ? "word" : "structure";
		String level = source.level() == null ? LEVEL : source.level().toString();
		List<String> explanations = teaching == null ? List.of() : teaching.explanations();

		StringBuilder text = new StringBuilder("""
				A learner whose native language is %s studies %s.
				Studied %s: %s%s
				Saved meaning: %s
				Level: %s

				Each item has a sentence in %s, its %s translation, and a back translation: what somebody wrote in %s \
				who saw only the %s translation.
				""".formatted(mother, target, studied, source.term(),
				source.partOfSpeech() == null ? "" : " (" + source.partOfSpeech() + ")", source.meaning(), level, target,
				mother, target, mother));
		Map<String, String> questions = new LinkedHashMap<>();
		for (int i = 0; i < explanations.size(); i++) {
			text.append("\nExplanation %d: %s\n".formatted(i + 1, explanations.get(i)));
			questions.put("true_" + (i + 1),
					"Is what explanation %d says about the studied %s true?".formatted(i + 1, studied));
			questions.put("spelled_" + (i + 1),
					"Is the %s in explanation %d correct, without spelling mistakes?".formatted(mother, i + 1));
		}
		for (int i = 0; i < sentences.size(); i++) {
			DraftSentence item = sentences.get(i);
			int number = i + 1;
			text.append("\nItem %1$d\nSentence %1$d: %2$s\nTranslation %1$d: %3$s\nBack translation %1$d: %4$s\n"
				.formatted(number, item.sentence(), item.translation(), back.get(i)));
			for (SentenceReview.Question question : SentenceReview.Question.values()) {
				String wording = question != SentenceReview.Question.STUDIED_RIGHT ? question.text
						: kind == EntryKind.WORD
								? "In sentence {i}, is the studied word, in whatever form, the normal choice of a native speaker for the saved meaning?"
								: "Is the studied structure used in sentence {i}, and used correctly?";
				questions.put(id(question, number),
						wording.replace("{i}", "" + number)
							.replace("{target}", target)
							.replace("{native}", mother)
							.replace("{kind}", studied)
							.replace("{level}", level));
			}
			for (int order = 0; order < item.accepted().size(); order++) {
				text.append("Other order %d of sentence %d: %s\n".formatted(order + 1, number, item.accepted().get(order)));
				questions.put("order_" + number + "_" + (order + 1),
						"Is other order %d of sentence %d a correct %s sentence that means the same as sentence %d?"
							.formatted(order + 1, number, target, number));
			}
		}

		Map<String, Double> answers = ai.decide(new DecisionRequest("review_lesson", text.toString(), questions, timeout));
		if (!answers.keySet().containsAll(questions.keySet())) {
			throw AiException.invalidResponse();
		}
		List<SentenceReview> reviews = new ArrayList<>();
		List<List<String>> orders = new ArrayList<>();
		for (int i = 0; i < sentences.size(); i++) {
			Map<SentenceReview.Question, Double> about = new EnumMap<>(SentenceReview.Question.class);
			for (SentenceReview.Question question : SentenceReview.Question.values()) {
				about.put(question, answers.get(id(question, i + 1)));
			}
			reviews.add(new SentenceReview(about));
			List<String> right = new ArrayList<>();
			List<String> accepted = sentences.get(i).accepted();
			for (int order = 0; order < accepted.size(); order++) {
				if (agrees(answers.get("order_" + (i + 1) + "_" + (order + 1)))) {
					right.add(accepted.get(order));
				}
			}
			orders.add(right);
		}
		return new Review(refused("true_", explanations, answers), refused("spelled_", explanations, answers), reviews,
				orders);
	}

	private static String id(SentenceReview.Question question, int number) {
		return question.name().toLowerCase(Locale.ROOT) + "_" + number;
	}

	private static List<String> refused(String prefix, List<String> explanations, Map<String, Double> answers) {
		List<String> refused = new ArrayList<>();
		for (int i = 0; i < explanations.size(); i++) {
			if (!agrees(answers.get(prefix + (i + 1)))) {
				refused.add(explanations.get(i));
			}
		}
		return refused;
	}

}
