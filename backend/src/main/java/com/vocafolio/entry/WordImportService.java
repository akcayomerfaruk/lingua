package com.vocafolio.entry;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.vocafolio.common.error.ApiException;
import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.notebook.NotebookInfo;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Adds many words at once. All rows are checked before anything is written: invalid rows are
 * reported, the rest is saved in one transaction, so an unexpected failure leaves nothing behind.
 */
@Service
class WordImportService {

	private final NotebookAccess notebooks;

	private final WordRepository words;

	private final NewEntries newEntries;

	private final LabelRepository labels;

	private final LabelSelection labelSelection;

	private final RowValidator validator;

	private final EditGuard guard;

	private final Clock clock;

	WordImportService(NotebookAccess notebooks, WordRepository words, NewEntries newEntries,
			LabelRepository labels, LabelSelection labelSelection, RowValidator validator, EditGuard guard,
			Clock clock) {
		this.notebooks = notebooks;
		this.words = words;
		this.newEntries = newEntries;
		this.labels = labels;
		this.labelSelection = labelSelection;
		this.validator = validator;
		this.guard = guard;
		this.clock = clock;
	}

	@Transactional
	WordImportResponse importRows(Long userId, Long notebookId, WordImportRequest request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		// Loaded once for all rows instead of once per row.
		Map<Long, Word> replaceable = replaceable(notebookId, request.rows());
		Map<Long, Label> available = labels
			.findByNotebookIdAndScopeOrderByPositionAscIdAsc(notebookId, LabelScope.WORD)
			.stream()
			.collect(Collectors.toMap(Label::getId, Function.identity()));

		List<CheckedRow> checked = new ArrayList<>();
		List<ImportError> errors = new ArrayList<>();
		Set<Long> replaced = new HashSet<>();
		for (int i = 0; i < request.rows().size(); i++) {
			try {
				CheckedRow row = check(request.rows().get(i), notebook, replaceable, available);
				if (row.existing() != null) {
					if (replaced.contains(row.existing().getId())) {
						throw EntryErrors.validation("replaceWordId: an earlier row already replaces this word");
					}
					WordService.askGuard(guard, notebook, row.existing(), row.request(), row.meanings());
					replaced.add(row.existing().getId());
				}
				checked.add(row);
			}
			catch (ApiException ex) {
				errors.add(ImportError.of(i, ex));
			}
		}

		Label common = checked.isEmpty() || request.labelName() == null || request.labelName().isBlank() ? null
				: labelSelection.findOrCreate(notebookId, LabelScope.WORD, request.labelName(), request.labelColor());
		Instant now = clock.instant();
		List<Word> created = new ArrayList<>();
		for (CheckedRow row : checked) {
			Word word = row.apply(notebookId, common, now);
			if (row.existing() == null) {
				created.add(word);
			}
		}
		words.flush();
		newEntries.addWords(created);
		return new WordImportResponse(created.size(), replaced.size(), errors,
				common == null ? null : LabelResponse.of(common));
	}

	private Map<Long, Word> replaceable(Long notebookId, List<WordImportRequest.Row> rows) {
		Set<Long> ids = rows.stream()
			.map(WordImportRequest.Row::replaceWordId)
			.filter(Objects::nonNull)
			.collect(Collectors.toSet());
		return words.findByIdInAndNotebookId(ids, notebookId)
			.stream()
			.collect(Collectors.toMap(Word::getId, Function.identity()));
	}

	private CheckedRow check(WordImportRequest.Row row, NotebookInfo notebook, Map<Long, Word> replaceable,
			Map<Long, Label> available) {
		validator.check(row);
		validator.check(row.word());
		Word existing = null;
		if (row.action() == ImportAction.REPLACE) {
			existing = replaceable.get(row.replaceWordId());
			if (existing == null) {
				throw EntryErrors.wordNotFound();
			}
			existing.requireVersion(row.word().version());
		}
		if (!available.keySet().containsAll(row.word().labelIds())) {
			throw EntryErrors.invalidSelection("labelIds: unknown label");
		}
		return new CheckedRow(row.word(), existing, WordService.meanings(notebook, row.word()),
				row.word().labelIds().stream().map(available::get).toList());
	}

	/** {@code existing} is null for a new word. */
	private record CheckedRow(WordRequest request, Word existing, Map<String, String> meanings,
			Collection<Label> labels) {

		Word apply(Long notebookId, Label common, Instant now) {
			Set<Label> all = new HashSet<>(labels);
			if (common != null) {
				all.add(common);
			}
			if (existing == null) {
				return new Word(notebookId, request, meanings, all, now);
			}
			all.addAll(existing.getLabels());
			existing.change(request, meanings, all, now);
			return existing;
		}

	}

}
