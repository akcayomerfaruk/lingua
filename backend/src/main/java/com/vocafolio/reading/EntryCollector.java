package com.vocafolio.reading;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.vocafolio.ai.AiException;
import com.vocafolio.entry.NotebookEntries;
import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.notebook.NotebookInfo;
import com.vocafolio.suggestion.Languages;
import com.vocafolio.suggestion.SenseDetails;
import com.vocafolio.suggestion.WordDetails;

import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Turns a candidate from a text into a notebook entry: {@code revise} takes the learner's corrections
 * without the AI, {@code prepare} fills the fields of a word the learner decided to keep, and
 * {@code save} adds all or none. The AI is asked before the saving transaction starts.
 */
@Service
class EntryCollector {

	private static final Duration MATCH_TIMEOUT = Duration.ofSeconds(20);

	private final NotebookAccess notebooks;

	private final NotebookEntries entries;

	private final SenseDetails senses;

	private final ReadingAi ai;

	private final Receipts receipts;

	private final TransactionTemplate transaction;

	EntryCollector(NotebookAccess notebooks, NotebookEntries entries, SenseDetails senses, ReadingAi ai,
			Receipts receipts, TransactionTemplate transaction) {
		this.notebooks = notebooks;
		this.entries = entries;
		this.senses = senses;
		this.ai = ai;
		this.receipts = receipts;
		this.transaction = transaction;
	}

	ReadingResponses.CandidateView prepare(Long userId, Long notebookId, String token) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		Candidate candidate = receipts.open(token, userId, notebookId, Receipts.CANDIDATE, Candidate.class);
		return sealed(userId, notebookId, prepared(userId, notebook, candidate));
	}

	ReadingResponses.CandidateView revise(Long userId, Long notebookId, ReadingRequests.Revision request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		Candidate original = receipts.open(request.token(), userId, notebookId, Receipts.CANDIDATE, Candidate.class);
		if (!original.reliable() || original.prepared()) {
			throw ReadingErrors.invalidSelection();
		}
		String description = request.description() == null ? "" : request.description().strip();
		Candidate candidate = original.withEntry(request.term().strip(), request.meaning().strip(), description,
				request.level());
		if (candidate.topicKind()) {
			if (description.length() < 10) {
				throw ReadingErrors.invalidSelection();
			}
		}
		else if (!candidate.term().equals(original.term()) || !candidate.meaning().equals(original.meaning())) {
			// The translations into the helper languages no longer fit; preparing asks for new ones.
			candidate = candidate.withMeanings(Map.of(notebook.nativeLanguage(), candidate.meaning()))
				.withRefreshExample(original.refreshExample() || !candidate.term().equals(original.term()));
		}
		return sealed(userId, notebookId, candidate);
	}

	ReadingResponses.SaveResult save(Long userId, Long notebookId, List<String> tokens) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		List<Candidate> candidates = tokens.stream()
			.map(token -> receipts.open(token, userId, notebookId, Receipts.CANDIDATE, Candidate.class))
			.toList();
		if (candidates.stream().anyMatch(candidate -> !candidate.prepared())) {
			throw ReadingErrors.invalidSelection();
		}
		// The AI compares senses now, so no transaction waits for it.
		List<Long> matches = candidates.stream().map(candidate -> existing(userId, notebook, candidate)).toList();
		return transaction.execute(status -> {
			entries.lockForAdding(notebookId);
			List<ReadingResponses.Saved> saved = new ArrayList<>();
			int words = 0;
			int topics = 0;
			for (int i = 0; i < candidates.size(); i++) {
				Candidate candidate = candidates.get(i);
				Long id = stillThere(notebook, candidate, matches.get(i));
				if (id == null && candidate.topicKind()) {
					id = entries.addTopic(notebook, candidate.term(), candidate.savedDescription(), candidate.level());
					topics++;
				}
				else if (id == null) {
					id = entries.addWord(notebook, newWord(notebook, candidate));
					words++;
				}
				saved.add(new ReadingResponses.Saved(candidate.kind(), id));
			}
			return new ReadingResponses.SaveResult(saved, new ReadingResponses.Added(words, topics));
		});
	}

	/**
	 * The entry this candidate already is: the same term with the same meaning, or one the AI
	 * judges to be the same sense (for a topic: the same rule and scope). Null if none.
	 */
	Long existing(Long userId, NotebookInfo notebook, Candidate candidate) {
		Long same = exact(notebook, candidate);
		if (same != null) {
			return same;
		}
		Map<String, Object> input = new LinkedHashMap<>();
		List<Long> ids;
		String instruction;
		if (candidate.topicKind()) {
			List<NotebookEntries.SameTopic> rows = entries.topicsNamed(notebook, candidate.term());
			if (rows.isEmpty()) {
				return null;
			}
			ids = rows.stream().map(NotebookEntries.SameTopic::id).toList();
			input.put("candidate", candidate.description());
			input.put("existing", rows.stream().map(row -> Map.of("id", row.id(), "description", row.description())).toList());
			instruction = ReadingPrompts.TOPIC_SCOPE;
		}
		else {
			List<NotebookEntries.SameWord> rows = entries.wordsNamed(notebook, candidate.term());
			if (rows.isEmpty()) {
				return null;
			}
			ids = rows.stream().map(NotebookEntries.SameWord::id).toList();
			input.put("candidate", Map.of("term", candidate.term(), "meaning", candidate.meaning()));
			input.put("existing", rows.stream()
				.map(row -> Map.of("id", row.id(), "meanings", row.meaning() == null ? List.of() : List.of(row.meaning())))
				.toList());
			instruction = ReadingPrompts.WORD_SENSE;
		}
		Drafts.SenseMatch match = ai.ask(userId, "reading_same_entry", instruction, input, ReadingSchemas.SENSE_MATCH,
				Drafts.SenseMatch.class, MATCH_TIMEOUT);
		return match != null && ids.contains(match.existingId()) ? match.existingId() : null;
	}

	/** The same name and the same meaning, or for a topic the same saved description. */
	private Long exact(NotebookInfo notebook, Candidate candidate) {
		if (candidate.topicKind()) {
			String description = ReadingRules.normalize(candidate.savedDescription());
			return entries.topicsNamed(notebook, candidate.term())
				.stream()
				.filter(row -> ReadingRules.normalize(row.description()).equals(description))
				.map(NotebookEntries.SameTopic::id)
				.findFirst()
				.orElse(null);
		}
		String meaning = ReadingRules.normalize(candidate.meaning());
		return entries.wordsNamed(notebook, candidate.term())
			.stream()
			.filter(row -> ReadingRules.normalize(row.meaning()).equals(meaning))
			.map(NotebookEntries.SameWord::id)
			.findFirst()
			.orElse(null);
	}

	/** Inside the saving transaction: an exact twin, else the AI's match if it was not deleted meanwhile. */
	private Long stillThere(NotebookInfo notebook, Candidate candidate, Long match) {
		Long same = exact(notebook, candidate);
		if (same != null || match == null) {
			return same;
		}
		List<Long> ids = candidate.topicKind()
				? entries.topicsNamed(notebook, candidate.term()).stream().map(NotebookEntries.SameTopic::id).toList()
				: entries.wordsNamed(notebook, candidate.term()).stream().map(NotebookEntries.SameWord::id).toList();
		return ids.contains(match) ? match : null;
	}

	/** Fills a word's fields from the dictionary suggestion; a topic needs nothing more. */
	private Candidate prepared(Long userId, NotebookInfo notebook, Candidate candidate) {
		if (!candidate.reliable()) {
			throw ReadingErrors.invalidSelection();
		}
		if (candidate.topicKind()) {
			return candidate.prepared(candidate.example(), candidate.translation(), null);
		}
		Map<String, String> meanings = new LinkedHashMap<>(candidate.meanings());
		if (!meanings.keySet().containsAll(notebook.helperLanguages())) {
			meanings.putAll(helperMeanings(userId, notebook, candidate));
		}
		WordDetails details = senses.details(userId, notebook.id(), candidate.term(), candidate.partOfSpeech(),
				candidate.meaning());
		String example = candidate.refreshExample() ? details.exampleSentence() : candidate.example();
		String translation = candidate.refreshExample() ? details.exampleTranslation() : candidate.translation();
		WordDetails kept = new WordDetails(details.partOfSpeech(), details.phonetic(), details.phoneticNative(),
				details.pronunciationNoteNative(), candidate.level(), details.definitionTarget(), example, translation,
				details.synonyms(), details.antonyms(), details.wordFamily());
		// The level is the one the learner saw and could change, not another guess of the AI.
		return candidate.withMeanings(meanings).prepared(example, translation, kept);
	}

	private Map<String, String> helperMeanings(Long userId, NotebookInfo notebook, Candidate candidate) {
		List<String> helpers = notebook.helperLanguages();
		if (helpers.isEmpty()) {
			return Map.of();
		}
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("term", candidate.term());
		input.put("meaning", candidate.meaning());
		input.put("target_language", Languages.name(notebook.targetLanguage()));
		input.put("native_language", Languages.name(notebook.nativeLanguage()));
		input.put("languages", helpers);
		Drafts.Meanings answer = ai.ask(userId, "reading_meanings", ReadingPrompts.MEANINGS, input,
				ReadingSchemas.meanings(helpers), Drafts.Meanings.class, MATCH_TIMEOUT);
		Map<String, String> meanings = new LinkedHashMap<>();
		for (String code : helpers) {
			String text = answer == null || answer.meanings() == null ? null : answer.meanings().get(code);
			if (text == null || text.isBlank()) {
				throw AiException.invalidResponse();
			}
			meanings.put(code, text.strip());
		}
		return meanings;
	}

	private static NotebookEntries.NewWord newWord(NotebookInfo notebook, Candidate candidate) {
		WordDetails details = candidate.details();
		Map<String, String> meanings = new LinkedHashMap<>();
		candidate.meanings().forEach((code, text) -> {
			if (notebook.acceptsMeaningIn(code) && text != null && !text.isBlank()) {
				meanings.put(code, text);
			}
		});
		String partOfSpeech = details.partOfSpeech() == null ? candidate.partOfSpeech() : details.partOfSpeech();
		return new NotebookEntries.NewWord(candidate.term(), Candidate.PHRASE.equals(candidate.kind()), partOfSpeech,
				candidate.level(), details.phonetic(), details.phoneticNative(), details.pronunciationNoteNative(),
				details.definitionTarget(), details.exampleSentence(), details.exampleTranslation(), details.synonyms(),
				details.antonyms(), details.wordFamily(), meanings);
	}

	private ReadingResponses.CandidateView sealed(Long userId, Long notebookId, Candidate candidate) {
		return new ReadingResponses.CandidateView(candidate,
				receipts.seal(userId, notebookId, Receipts.CANDIDATE, candidate), null);
	}

}
