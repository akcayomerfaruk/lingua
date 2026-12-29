package com.vocafolio.suggestion;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiException;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.notebook.NotebookInfo;
import com.vocafolio.suggestion.WordDetails.Pronunciation;

import org.springframework.stereotype.Component;

/**
 * A second call reads the three pronunciation fields as an editor. Its answer must pass a few narrow
 * checks; if it does not, it gets one more try with the failed checks.
 */
@Component
class PronunciationReview {

	private static final Duration TIMEOUT = Duration.ofSeconds(25);

	private static final Pattern DGE_ENDING = Pattern.compile("dges?$", Pattern.CASE_INSENSITIVE);

	private final AiAssistant ai;

	PronunciationReview(AiAssistant ai) {
		this.ai = ai;
	}

	private record Answer(String phonetic, String phoneticNative, String pronunciationNoteNative, Boolean reliable) {
	}

	Pronunciation review(Long userId, String model, NotebookInfo notebook, String term, String sense,
			Pronunciation draft) {
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("term", term);
		input.put("sense", sense);
		input.put("target_language", Languages.name(notebook.targetLanguage()));
		input.put("native_language", Languages.name(notebook.nativeLanguage()));
		input.put("draft", draft);
		String instruction = SuggestionPrompts.PRONUNCIATION_REVIEW
				+ SuggestionPrompts.pronunciationGuide(notebook.targetLanguage(), notebook.nativeLanguage());
		for (int round = 1; round <= 2; round++) {
			Answer answer = ai.generate(userId, new AiRequest<>("review_pronunciation", model, instruction, input,
					SuggestionSchemas.PRONUNCIATION, Answer.class, TIMEOUT));
			if (!Boolean.TRUE.equals(answer.reliable()) || blank(answer.phonetic()) || blank(answer.phoneticNative())
					|| blank(answer.pronunciationNoteNative())) {
				break;
			}
			var corrected = new Pronunciation(answer.phonetic().strip(), answer.phoneticNative().strip(),
					answer.pronunciationNoteNative().strip());
			List<String> problems = conflicts(term, notebook, corrected);
			if (problems.isEmpty()) {
				return corrected;
			}
			input.put("problems", problems);
		}
		throw AiException.invalidResponse();
	}

	/** Narrow consistency checks for English words, not a full phonetic validator. */
	static List<String> conflicts(String term, NotebookInfo notebook, Pronunciation pronunciation) {
		List<String> problems = new ArrayList<>();
		if (!notebook.targetLanguage().equals("en")) {
			return problems;
		}
		String ipa = pronunciation.phonetic().replace("d͡ʒ", "dʒ");
		String reading = pronunciation.phoneticNative().toLowerCase(Locale.ROOT);
		if (DGE_ENDING.matcher(term.strip()).find() && !ipa.contains("dʒ")) {
			problems.add("The English -dge/-dges ending must keep the stem's /dʒ/ sound in the IPA.");
		}
		if (notebook.nativeLanguage().equals("tr")) {
			if (ipa.contains("dʒ") && !reading.contains("c")) {
				problems.add("The IPA contains /dʒ/: the Turkish reading needs c, not ç or j.");
			}
			if (ipa.contains("n") && !reading.contains("n")) {
				problems.add("The IPA contains /n/: keep n in the reading.");
			}
			if (ipa.contains("ʌ") && !reading.contains("a")) {
				problems.add("Use Turkish spelling: write /ʌ/ as a short relaxed a, not English uh or u.");
			}
		}
		return problems;
	}

	private static boolean blank(String text) {
		return text == null || text.isBlank();
	}

}
