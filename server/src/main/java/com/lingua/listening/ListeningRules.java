package com.lingua.listening;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

import com.lingua.ai.Attempts;
import com.lingua.listening.ListeningState.Material;
import com.lingua.listening.ListeningState.Question;

/** The rules of listening that need neither Spring nor the AI. Taken over from the Python version. */
final class ListeningRules {

	static final int QUESTIONS = 4;

	private static final Pattern SPACES = Pattern.compile("(?U)\\s+");

	private static final Pattern SENTENCE_BREAK = Pattern.compile("(?U)(?<=[.!?…])\\s+|\\n+");

	private static final Pattern TITLE_MARKS = Pattern.compile("^[ #.!?…]+|[ #.!?…]+$");

	private ListeningRules() {
	}

	/** What is read aloud: the title, then the text. */
	static String narration(Material material) {
		String title = material.title() == null ? "" : material.title().strip();
		if (title.isEmpty() || startsWithTitle(title, material.passage())) {
			return material.passage();
		}
		return title + (".!?…".indexOf(title.charAt(title.length() - 1)) >= 0 ? "" : ".") + "\n\n" + material.passage();
	}

	static boolean startsWithTitle(String title, String passage) {
		return bare(passage.stripLeading().split("\n", 2)[0]).equals(bare(title));
	}

	/** The text without a first line that only repeats the title. */
	static String withoutTitle(String title, String passage) {
		if (!startsWithTitle(title, passage)) {
			return passage;
		}
		String[] parts = passage.stripLeading().split("\n", 2);
		return parts.length < 2 ? "" : parts[1].stripLeading();
	}

	static List<String> sentences(String passage) {
		return Arrays.stream(SENTENCE_BREAK.split(passage)).map(String::strip).filter(part -> !part.isEmpty()).toList();
	}

	/** Four different questions, each with one right option among different ones and evidence from the text. */
	static Material checked(Material material) {
		if (material == null || blank(material.title()) || material.title().length() > 200 || blank(material.passage())
				|| material.passage().length() > 15000 || material.questions() == null
				|| material.questions().size() != QUESTIONS) {
			throw new Attempts.Unusable();
		}
		Set<String> asked = new HashSet<>();
		for (Question question : material.questions()) {
			if (question == null || blank(question.question()) || blank(question.explanation())
					|| blank(question.evidence()) || !material.passage().contains(question.evidence())
					|| !distinctTexts(question.options()) || question.answer() == null || question.answer() < 0
					|| question.answer() >= question.options().size() || question.optionFeedback() == null
					|| question.optionFeedback().size() != question.options().size()
					|| question.optionFeedback().stream().anyMatch(ListeningRules::blank)
					|| !asked.add(normalize(question.question()))) {
				throw new Attempts.Unusable();
			}
		}
		return material;
	}

	private static boolean distinctTexts(List<String> options) {
		return options != null && options.size() >= 2 && options.size() <= 5
				&& options.stream().noneMatch(ListeningRules::blank)
				&& options.stream().map(ListeningRules::normalize).distinct().count() == options.size();
	}

	static boolean blank(String value) {
		return value == null || value.isBlank();
	}

	private static String bare(String line) {
		return TITLE_MARKS.matcher(normalize(line)).replaceAll("");
	}

	private static String normalize(String value) {
		String text = Normalizer.normalize(value, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
		return SPACES.matcher(text.strip()).replaceAll(" ");
	}

}
