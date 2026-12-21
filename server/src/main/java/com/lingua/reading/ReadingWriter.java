package com.lingua.reading;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.lingua.ai.AiException;
import com.lingua.entry.NotebookEntries;
import com.lingua.notebook.NotebookAccess;
import com.lingua.notebook.NotebookInfo;
import com.lingua.suggestion.Languages;

import org.springframework.stereotype.Service;

/** Writes reading texts and their comprehension questions. Saves nothing; holds no connection while the AI answers. */
@Service
class ReadingWriter {

	/** The word ranges the length options promise. */
	enum Length {

		TINY(80, 120), SHORT(120, 200), MEDIUM(200, 350), LONG(350, 600), EXTENDED(600, 900);

		final int min;

		final int max;

		Length(int min, int max) {
			this.min = min;
			this.max = max;
		}

		boolean fits(String passage) {
			int words = ReadingRules.wordCount(passage);
			return words >= min && words <= max;
		}

	}

	/** The checked questions of one text, inside a receipt. */
	record QuestionPacket(String passageHash, List<StoredQuestion> questions) {
	}

	private static final Duration PASSAGE_TIMEOUT = Duration.ofSeconds(60);

	private static final Duration QUESTIONS_TIMEOUT = Duration.ofSeconds(40);

	private static final int MAX_WORDS = 20;

	private static final int MAX_TOPICS = 5;

	private final NotebookAccess notebooks;

	private final NotebookEntries entries;

	private final ReadingAi ai;

	private final Receipts receipts;

	ReadingWriter(NotebookAccess notebooks, NotebookEntries entries, ReadingAi ai, Receipts receipts) {
		this.notebooks = notebooks;
		this.entries = entries;
		this.ai = ai;
		this.receipts = receipts;
	}

	ReadingResponses.Passage passage(Long userId, Long notebookId, ReadingRequests.Passage request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		String source = request.source() == null ? "free" : request.source();
		List<NotebookEntries.PracticeWord> words = List.of();
		List<NotebookEntries.PracticeTopic> topics = List.of();
		if (!"free".equals(source)) {
			String fallback = "selected".equals(source) ? "manual" : "auto";
			words = pick(request.wordSelection(), fallback, request.wordIds(),
					ids -> entries.studiedWords(notebook, ids, MAX_WORDS), NotebookEntries.PracticeWord::id);
			topics = pick(request.topicSelection(), fallback, request.topicIds(),
					ids -> entries.studiedTopics(notebook, ids, MAX_TOPICS), NotebookEntries.PracticeTopic::id);
		}
		String level = request.level() == null || "auto".equals(request.level()) ? commonLevel(words) : request.level();
		Length length = request.length() == null ? Length.MEDIUM : Length.valueOf(request.length().toUpperCase(Locale.ROOT));

		Map<String, Object> input = new LinkedHashMap<>();
		input.put("target_language", Languages.name(notebook.targetLanguage()));
		input.put("native_language", Languages.name(notebook.nativeLanguage()));
		input.put("level", level);
		input.put("topic", request.topic() == null ? "" : request.topic().strip());
		input.put("words", words.stream()
			.map(word -> Map.of("term", word.term(), "meaning", Objects.requireNonNullElse(word.meaning(), "")))
			.toList());
		input.put("topics", topics.stream()
			.map(topic -> Map.of("title", topic.title(), "description", Objects.requireNonNullElse(topic.description(), "")))
			.toList());
		input.put("length", Map.of("min", length.min, "max", length.max, "aim", (length.min + length.max) / 2));
		input.put("theme", request.theme() == null ? "auto" : request.theme());
		input.put("format", request.format() == null ? "auto" : request.format());

		Drafts.Passage draft = usable(ai.ask(userId, "reading_passage", ReadingPrompts.PASSAGE, input,
				ReadingSchemas.PASSAGE, Drafts.Passage.class, PASSAGE_TIMEOUT));
		boolean repaired = false;
		if (!length.fits(draft.passage())) {
			Map<String, Object> repair = new LinkedHashMap<>(input);
			repair.put("previous_draft", draft);
			repair.put("previous_word_count", ReadingRules.wordCount(draft.passage()));
			draft = usable(ai.ask(userId, "reading_passage_length", ReadingPrompts.PASSAGE_LENGTH, repair,
					ReadingSchemas.PASSAGE, Drafts.Passage.class, PASSAGE_TIMEOUT));
			repaired = true;
			if (!length.fits(draft.passage())) {
				throw ReadingErrors.lengthUnmet();
			}
		}
		var task = new ReadingAi.Task<>("reading_passage", ReadingPrompts.PASSAGE, input, ReadingSchemas.PASSAGE,
				Drafts.Passage.class, PASSAGE_TIMEOUT, passage -> {
					if (!complete(passage)) {
						throw new DraftProblem(ReadingPrompts.SCHEMA_PROBLEM);
					}
					if (!length.fits(passage.passage())) {
						throw ReadingErrors.lengthUnmet();
					}
				}, passage -> Map.of(), (passage, edits) -> passage, false);
		Drafts.Passage result = ai.reviewed(userId, task, draft, repaired ? 1 : 2);
		return new ReadingResponses.Passage(result.title().strip(), result.passage(), level, notebook.targetLanguage());
	}

	ReadingResponses.Questions questions(Long userId, Long notebookId, String passage) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		if (ReadingRules.wordCount(passage) < ReadingRules.MIN_QUESTION_WORDS) {
			throw ReadingErrors.tooShort();
		}
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("target_language", Languages.name(notebook.targetLanguage()));
		input.put("native_language", Languages.name(notebook.nativeLanguage()));
		input.put("passage", passage);
		var task = new ReadingAi.Task<>("reading_questions", ReadingPrompts.QUESTIONS, input,
				ReadingSchemas.QUESTIONS, Drafts.Questions.class, QUESTIONS_TIMEOUT,
				draft -> checkQuestions(passage, draft), ReadingWriter::explanations, ReadingWriter::withExplanations,
				"tr".equals(notebook.nativeLanguage()));
		List<StoredQuestion> questions = ai.reviewed(userId, task)
			.questions()
			.stream()
			.map(question -> new StoredQuestion(question.question().strip(),
					question.options().stream().map(String::strip).toList(), question.answer(),
					question.explanation().strip(), question.evidence()))
			.toList();
		String token = receipts.seal(userId, notebookId, Receipts.QUESTIONS,
				new QuestionPacket(ReadingRules.hash(passage), questions));
		return new ReadingResponses.Questions(questions.stream().map(ReadingResponses.Question::of).toList(), token);
	}

	/** Four different questions, each with one right option among different ones and evidence from the text. */
	static void checkQuestions(String passage, Drafts.Questions draft) {
		if (draft == null || draft.questions() == null || draft.questions().size() != 4) {
			throw new DraftProblem(ReadingPrompts.SCHEMA_PROBLEM);
		}
		Set<String> asked = new HashSet<>();
		for (Drafts.Question question : draft.questions()) {
			if (question == null || blank(question.question()) || blank(question.explanation())
					|| blank(question.evidence()) || !passage.contains(question.evidence())
					|| question.options() == null || question.options().size() < 2 || question.options().size() > 5
					|| question.options().stream().anyMatch(ReadingWriter::blank)
					|| question.options().stream().map(ReadingRules::normalize).distinct().count() != question.options().size()
					|| question.answer() == null || question.answer() < 0 || question.answer() >= question.options().size()
					|| !asked.add(ReadingRules.normalize(question.question()))) {
				throw new DraftProblem(ReadingPrompts.SCHEMA_PROBLEM);
			}
		}
	}

	private static Map<String, String> explanations(Drafts.Questions draft) {
		Map<String, String> fields = new LinkedHashMap<>();
		for (int i = 0; i < draft.questions().size(); i++) {
			fields.put("questions." + i + ".explanation", draft.questions().get(i).explanation());
		}
		return fields;
	}

	private static Drafts.Questions withExplanations(Drafts.Questions draft, Map<String, String> edits) {
		List<Drafts.Question> questions = new ArrayList<>(draft.questions());
		edits.forEach((field, text) -> {
			int index = Integer.parseInt(field.split("\\.")[1]);
			questions.set(index, questions.get(index).withExplanation(text));
		});
		return new Drafts.Questions(questions);
	}

	/**
	 * The entries a text should use: the chosen ones, random ones or none.
	 * @param fallback the selection when the request names none
	 */
	private static <T> List<T> pick(String selection, String fallback, List<Long> ids,
			Function<List<Long>, List<T>> load, Function<T, Long> id) {
		String mode = selection == null ? fallback : selection;
		if ("none".equals(mode)) {
			return List.of();
		}
		if (!"manual".equals(mode)) {
			return load.apply(null);
		}
		Set<Long> wanted = new HashSet<>(ids == null ? List.of() : ids);
		List<T> found = wanted.isEmpty() ? List.of() : load.apply(List.copyOf(wanted));
		if (!found.stream().map(id).collect(Collectors.toSet()).equals(wanted)) {
			throw ReadingErrors.invalidSelection();
		}
		return found;
	}

	/** The most common level among the words, A2 without any. */
	private static String commonLevel(List<NotebookEntries.PracticeWord> words) {
		Map<String, Long> counts = words.stream()
			.map(NotebookEntries.PracticeWord::level)
			.filter(Objects::nonNull)
			.collect(Collectors.groupingBy(Function.identity(), LinkedHashMap::new, Collectors.counting()));
		return counts.entrySet().stream().max(Map.Entry.comparingByValue()).map(Map.Entry::getKey).orElse("A2");
	}

	private static Drafts.Passage usable(Drafts.Passage draft) {
		if (!complete(draft)) {
			throw AiException.invalidResponse();
		}
		return draft;
	}

	private static boolean complete(Drafts.Passage draft) {
		return draft != null && !blank(draft.title()) && !blank(draft.passage()) && draft.title().length() <= 200
				&& draft.passage().length() <= 15000;
	}

	private static boolean blank(String value) {
		return value == null || value.isBlank();
	}

}
