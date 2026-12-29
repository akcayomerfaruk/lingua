package com.vocafolio.entry;

import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.vocafolio.account.UserCalendar;
import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.notebook.NotebookInfo;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
class WordService {

	private final NotebookAccess notebooks;

	private final WordRepository words;

	private final WordSearch search;

	private final UserCalendar calendar;

	private final LabelSelection labels;

	private final EditGuard guard;

	private final Clock clock;

	WordService(NotebookAccess notebooks, WordRepository words, WordSearch search, UserCalendar calendar,
			LabelSelection labels, EditGuard guard, Clock clock) {
		this.notebooks = notebooks;
		this.words = words;
		this.search = search;
		this.calendar = calendar;
		this.labels = labels;
		this.guard = guard;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	EntryPage<WordListItem> page(Long userId, Long notebookId, WordQuery query) {
		return search.page(notebooks.require(userId, notebookId), query, calendar.today(userId));
	}

	@Transactional(readOnly = true)
	StatusCounts counts(Long userId, Long notebookId) {
		notebooks.require(userId, notebookId);
		return search.counts(notebookId);
	}

	/** Every word in full, for the CSV export and for spotting duplicates before an import. */
	@Transactional(readOnly = true)
	List<WordResponse> export(Long userId, Long notebookId) {
		notebooks.require(userId, notebookId);
		return words.findByNotebookIdOrderByCreatedAtAscIdAsc(notebookId).stream().map(WordResponse::of).toList();
	}

	@Transactional(readOnly = true)
	WordResponse get(Long userId, Long notebookId, Long id) {
		notebooks.require(userId, notebookId);
		return WordResponse.of(find(notebookId, id));
	}

	WordResponse create(Long userId, Long notebookId, WordRequest request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		var word = new Word(notebookId, request, meanings(notebook, request),
				labels.resolve(notebookId, LabelScope.WORD, request.labelIds()), clock.instant());
		return WordResponse.of(words.saveAndFlush(word));
	}

	WordResponse update(Long userId, Long notebookId, Long id, WordRequest request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		Word word = find(notebookId, id);
		word.requireVersion(request.version());
		Map<String, String> meanings = meanings(notebook, request);
		askGuard(guard, notebook, word, request, meanings);
		word.change(request, meanings,
				labels.resolve(notebookId, LabelScope.WORD, request.labelIds()), clock.instant());
		return WordResponse.of(words.saveAndFlush(word));
	}

	void delete(Long userId, Long notebookId, Long id) {
		notebooks.require(userId, notebookId);
		words.delete(find(notebookId, id));
	}

	WordResponse setStatus(Long userId, Long notebookId, Long id, LearningStatus status) {
		notebooks.require(userId, notebookId);
		Word word = find(notebookId, id);
		word.chooseStatus(status, clock.instant());
		return WordResponse.of(words.saveAndFlush(word));
	}

	WordResponse attachLabel(Long userId, Long notebookId, Long id, Long labelId) {
		requireWordAndLabel(userId, notebookId, id, labelId);
		if (words.attachLabel(id, labelId) > 0) {
			words.touch(id, clock.instant());
		}
		return WordResponse.of(find(notebookId, id));
	}

	WordResponse detachLabel(Long userId, Long notebookId, Long id, Long labelId) {
		requireWordAndLabel(userId, notebookId, id, labelId);
		if (words.detachLabel(id, labelId) > 0) {
			words.touch(id, clock.instant());
		}
		return WordResponse.of(find(notebookId, id));
	}

	private void requireWordAndLabel(Long userId, Long notebookId, Long id, Long labelId) {
		notebooks.require(userId, notebookId);
		find(notebookId, id);
		labels.require(notebookId, LabelScope.WORD, labelId);
	}

	private Word find(Long notebookId, Long id) {
		return words.findByIdAndNotebookId(id, notebookId).orElseThrow(EntryErrors::wordNotFound);
	}

	static void askGuard(EditGuard guard, NotebookInfo notebook, Word word, WordRequest request,
			Map<String, String> meanings) {
		EntryContent.Content before = EntryContent.of(word, notebook.nativeLanguage());
		guard.beforeEdit(notebook.id(), EntryKind.WORD, word.getId(), before, before.edited(request.term(),
				meanings.get(notebook.nativeLanguage()), request.partOfSpeech(), request.level()),
				request.studyProgress());
	}

	/** Checks the languages and drops the empty ones. */
	static Map<String, String> meanings(NotebookInfo notebook, WordRequest request) {
		Map<String, String> meanings = new HashMap<>();
		request.meanings().forEach((language, value) -> {
			if (!notebook.acceptsMeaningIn(language)) {
				throw EntryErrors.invalidSelection("meanings: only the notebook's own languages are allowed");
			}
			if (value != null && !value.isBlank()) {
				meanings.put(language, value.strip());
			}
		});
		if (!meanings.containsKey(notebook.nativeLanguage())) {
			throw EntryErrors.missingMeaning();
		}
		return meanings;
	}

}
