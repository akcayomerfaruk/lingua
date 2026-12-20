package com.lingua.entry;

import java.time.Clock;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.lingua.common.error.ApiException;
import com.lingua.notebook.NotebookAccess;
import com.lingua.notebook.NotebookInfo;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
class WordService {

	private final NotebookAccess notebooks;

	private final WordRepository words;

	private final WordSearch search;

	private final LabelRepository labels;

	private final Clock clock;

	WordService(NotebookAccess notebooks, WordRepository words, WordSearch search, LabelRepository labels,
			Clock clock) {
		this.notebooks = notebooks;
		this.words = words;
		this.search = search;
		this.labels = labels;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	WordPage page(Long userId, Long notebookId, WordQuery query) {
		return search.page(notebooks.require(userId, notebookId), query);
	}

	@Transactional(readOnly = true)
	WordCounts counts(Long userId, Long notebookId) {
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
		var word = new Word(notebookId, request, meanings(notebook, request), labels(notebookId, request.labelIds()),
				clock.instant());
		return WordResponse.of(words.saveAndFlush(word));
	}

	WordResponse update(Long userId, Long notebookId, Long id, WordRequest request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		if (request.version() == null) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "validation_error",
					"version: required for an update");
		}
		Word word = find(notebookId, id);
		// Catches an old form. @Version catches two updates running at the same moment.
		if (!request.version().equals(word.getVersion())) {
			throw EntryErrors.entryChanged();
		}
		word.change(request, meanings(notebook, request), labels(notebookId, request.labelIds()), clock.instant());
		return WordResponse.of(words.saveAndFlush(word));
	}

	void delete(Long userId, Long notebookId, Long id) {
		notebooks.require(userId, notebookId);
		words.delete(find(notebookId, id));
	}

	WordResponse setStatus(Long userId, Long notebookId, Long id, LearningStatus status) {
		notebooks.require(userId, notebookId);
		Word word = find(notebookId, id);
		if (status != word.getLearningStatus()) {
			if (status == LearningStatus.REVIEWING || status == LearningStatus.LEARNED) {
				throw EntryErrors.completeLearningFirst();
			}
			word.restart(status, clock.instant());
		}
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
		labels.findByIdAndNotebookIdAndScope(labelId, notebookId, LabelScope.WORD)
			.orElseThrow(EntryErrors::labelNotFound);
	}

	private Word find(Long notebookId, Long id) {
		return words.findByIdAndNotebookId(id, notebookId).orElseThrow(EntryErrors::wordNotFound);
	}

	private static Map<String, String> meanings(NotebookInfo notebook, WordRequest request) {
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

	private List<Label> labels(Long notebookId, List<Long> ids) {
		Set<Long> wanted = new HashSet<>(ids);
		List<Label> found = wanted.isEmpty() ? List.of()
				: labels.findByIdInAndNotebookIdAndScope(wanted, notebookId, LabelScope.WORD);
		if (found.size() != wanted.size()) {
			throw EntryErrors.invalidSelection("labelIds: unknown label");
		}
		return found;
	}

}
