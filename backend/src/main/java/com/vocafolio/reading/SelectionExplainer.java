package com.vocafolio.reading;

import java.time.Duration;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.notebook.NotebookInfo;
import com.vocafolio.suggestion.Languages;
import com.vocafolio.suggestion.PartsOfSpeech;

import org.springframework.stereotype.Service;

/**
 * Explains a word, phrase or grammar point the learner selected in a text, sentence or message,
 * and makes it a candidate entry. Saves nothing.
 */
@Service
public class SelectionExplainer {

	private static final Duration TIMEOUT = Duration.ofSeconds(30);

	private static final Set<String> LEVELS = Set.of("A1", "A2", "B1", "B2", "C1", "C2");

	private static final List<String> NATIVE_FIELDS = List.of("explanation", "meaning", "description", "translation",
			"usage");

	private final NotebookAccess notebooks;

	private final ReadingAi ai;

	private final EntryCollector collector;

	private final Receipts receipts;

	SelectionExplainer(NotebookAccess notebooks, ReadingAi ai, EntryCollector collector, Receipts receipts) {
		this.notebooks = notebooks;
		this.ai = ai;
		this.collector = collector;
		this.receipts = receipts;
	}

	/** A message next to the one the learner selected in. */
	public record Turn(String role, String text) {
	}

	/**
	 * Explains a word or phrase selected in a message of a conversation. The result can be
	 * collected like one from a text.
	 * @param start and {@code end} count the characters of the message as code points
	 * @param conversation the messages around it, which may decide the meaning
	 */
	public ReadingResponses.CandidateView explainInConversation(Long userId, Long notebookId, String message,
			String selection, int start, int end, List<Turn> conversation) {
		return explain(userId, notebookId, new ReadingRequests.Selection(message, selection, start, end, "word"),
				conversation);
	}

	ReadingResponses.CandidateView explain(Long userId, Long notebookId, ReadingRequests.Selection request) {
		return explain(userId, notebookId, request, List.of());
	}

	private ReadingResponses.CandidateView explain(Long userId, Long notebookId, ReadingRequests.Selection request,
			List<Turn> conversation) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		String passage = request.passage();
		ReadingRules.Span span = ReadingRules.trim(passage,
				ReadingRules.locate(passage, request.selection(), request.start(), request.end()));
		if (ReadingRules.incomplete(passage, span, notebook.targetLanguage())) {
			return new ReadingResponses.CandidateView(Candidate.incomplete(request.kind()), null, null);
		}
		String selected = span.of(passage);
		List<String> sentences = ReadingRules.touching(passage, span);
		boolean wholeSentence = request.kind() == null
				&& ReadingRules.wholeSentence(selected, sentences, notebook.targetLanguage());
		List<String> codes = Stream.concat(Stream.of(notebook.nativeLanguage()), notebook.helperLanguages().stream())
			.toList();

		Map<String, Object> input = new LinkedHashMap<>();
		input.put("target_language", Languages.name(notebook.targetLanguage()));
		input.put("native_language", Languages.name(notebook.nativeLanguage()));
		input.put("meaning_languages", codes);
		input.put("passage", passage);
		input.put("selection", selected);
		input.put("start", passage.codePointCount(0, span.start()));
		input.put("end", passage.codePointCount(0, span.end()));
		input.put("requested_notebook",
				request.kind() == null ? "auto" : Candidate.TOPIC.equals(request.kind()) ? "topics" : "vocabulary");
		input.put("source_sentences", sentences);
		input.put("whole_sentence", wholeSentence);
		if (!conversation.isEmpty()) {
			input.put("conversation_context", conversation);
		}

		var task = new ReadingAi.Task<>("reading_explain", ReadingPrompts.EXPLAIN, input,
				ReadingSchemas.analysis(codes), Drafts.Analysis.class, TIMEOUT,
				analysis -> check(analysis, request.kind(), wholeSentence, sentences, codes),
				SelectionExplainer::nativeFields, SelectionExplainer::edited, "tr".equals(notebook.nativeLanguage()));
		Drafts.Analysis analysis = ai.reviewed(userId, task);

		if (!analysis.isReliable()) {
			String reason = text(analysis.reason());
			Candidate guidance = new Candidate(analysis.explanation().strip(), kind(analysis, request.kind()), false, "",
					"", "", "", "", "", "", Map.of(), "",
					"unsupported_kind".equals(reason) ? reason : "insufficient_context", null,
					false, false);
			return new ReadingResponses.CandidateView(guidance, null, null);
		}
		boolean topic = Candidate.TOPIC.equals(analysis.kind());
		Map<String, String> meanings = new LinkedHashMap<>();
		if (!topic) {
			meanings.put(notebook.nativeLanguage(), analysis.meaning().strip());
			for (String code : notebook.helperLanguages()) {
				meanings.put(code, analysis.meanings().get(code).strip());
			}
		}
		Candidate candidate = new Candidate(analysis.explanation().strip(), analysis.kind(), true,
				analysis.term().strip(), analysis.meaning().strip(),
				topic ? "" : PartsOfSpeech.normalize(analysis.partOfSpeech()), analysis.level(),
				text(analysis.description()), analysis.example().strip(), analysis.translation().strip(), meanings,
				text(analysis.usage()), "", null, false, false);
		Long existing = collector.existing(userId, notebook, candidate);
		String token = existing != null ? null
				: receipts.seal(userId, notebookId, Receipts.CANDIDATE, candidate);
		return new ReadingResponses.CandidateView(candidate, token, existing, otherMeanings(analysis));
	}

	/** Both wrong meanings, or none: they only make a choice when they differ from the right one and each other. */
	private static List<String> otherMeanings(Drafts.Analysis analysis) {
		if (Candidate.TOPIC.equals(analysis.kind()) || analysis.otherMeanings() == null) {
			return List.of();
		}
		Set<String> seen = new HashSet<>(Set.of(text(analysis.meaning()).toLowerCase(Locale.ROOT)));
		List<String> wrong = analysis.otherMeanings()
			.stream()
			.map(SelectionExplainer::text)
			.filter(value -> !value.isEmpty() && seen.add(value.toLowerCase(Locale.ROOT)))
			.toList();
		return wrong.size() == 2 ? wrong : List.of();
	}

	/**
	 * A whole sentence must become a grammar topic. A reliable entry must be complete, of the
	 * requested kind, and take its example word for word from the text.
	 */
	static void check(Drafts.Analysis analysis, String requestedKind, boolean wholeSentence, List<String> sentences,
			List<String> codes) {
		if (analysis == null || analysis.reliable() == null || blank(analysis.explanation())
				|| !Set.of("word", "phrase", Candidate.TOPIC).contains(analysis.kind())) {
			throw new DraftProblem(ReadingPrompts.SCHEMA_PROBLEM);
		}
		if (wholeSentence && (!analysis.isReliable() || !Candidate.TOPIC.equals(analysis.kind()))) {
			throw new DraftProblem(ReadingPrompts.SENTENCE_FOCUS);
		}
		if (!analysis.isReliable()) {
			return;
		}
		boolean topic = Candidate.TOPIC.equals(analysis.kind());
		if (!LEVELS.contains(analysis.level()) || blank(analysis.term()) || blank(analysis.meaning())
				|| blank(analysis.example()) || blank(analysis.translation())
				|| (Candidate.TOPIC.equals(requestedKind) && !topic) || (requestedKind != null && !Candidate.TOPIC.equals(requestedKind) && topic)
				|| !sentences.contains(analysis.example().strip())) {
			throw new DraftProblem(ReadingPrompts.SCHEMA_PROBLEM);
		}
		if (topic) {
			if (text(analysis.description()).length() < 10) {
				throw new DraftProblem(ReadingPrompts.SCHEMA_PROBLEM);
			}
		}
		else if (PartsOfSpeech.normalize(analysis.partOfSpeech()) == null || analysis.meanings() == null
				|| codes.stream().anyMatch(code -> blank(analysis.meanings().get(code)))) {
			throw new DraftProblem(ReadingPrompts.SCHEMA_PROBLEM);
		}
	}

	private static Map<String, String> nativeFields(Drafts.Analysis analysis) {
		Map<String, String> fields = new LinkedHashMap<>();
		fields.put("explanation", text(analysis.explanation()));
		fields.put("meaning", text(analysis.meaning()));
		fields.put("description", text(analysis.description()));
		fields.put("translation", text(analysis.translation()));
		fields.put("usage", text(analysis.usage()));
		return fields;
	}

	private static Drafts.Analysis edited(Drafts.Analysis analysis, Map<String, String> edits) {
		Map<String, String> fields = nativeFields(analysis);
		edits.forEach((field, value) -> {
			if (NATIVE_FIELDS.contains(field)) {
				fields.put(field, value);
			}
		});
		return new Drafts.Analysis(fields.get("explanation"), analysis.kind(), analysis.reliable(), analysis.term(),
				fields.get("meaning"), analysis.partOfSpeech(), analysis.level(), fields.get("description"),
				analysis.example(), fields.get("translation"), analysis.meanings(), fields.get("usage"),
				analysis.reason(), analysis.otherMeanings());
	}

	private static String kind(Drafts.Analysis analysis, String requested) {
		return analysis.kind() != null ? analysis.kind() : requested == null ? "word" : requested;
	}

	private static String text(String value) {
		return value == null ? "" : value.strip();
	}

	private static boolean blank(String value) {
		return value == null || value.isBlank();
	}

}
