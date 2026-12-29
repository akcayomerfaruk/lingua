package com.vocafolio.notebook;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.vocafolio.common.error.ApiException;
import com.vocafolio.common.persistence.ConstraintViolations;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
class NotebookService {

	static final Duration UNDO_PERIOD = Duration.ofSeconds(8);

	private final NotebookRepository notebooks;

	private final LanguageRepository languages;

	private final Clock clock;

	NotebookService(NotebookRepository notebooks, LanguageRepository languages, Clock clock) {
		this.notebooks = notebooks;
		this.languages = languages;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	List<NotebookResponse> list(Long userId) {
		return notebooks.findActive(userId).stream().map(NotebookResponse::of).toList();
	}

	@Transactional(readOnly = true)
	NotebookResponse get(Long userId, Long id) {
		return notebooks.findActive(id, userId).map(NotebookResponse::of).orElseThrow(NotebookService::notFound);
	}

	NotebookResponse create(Long userId, CreateNotebookRequest request) {
		Language target = language(request.targetLanguage(), "targetLanguage");
		Language nativeLanguage = language(request.nativeLanguage(), "nativeLanguage");
		List<Language> helpers = request.helperLanguages()
			.stream()
			.map(code -> language(code, "helperLanguages"))
			.toList();
		requireDifferentLanguages(target, nativeLanguage, helpers);
		rejectSameSetup(userId, target, nativeLanguage, helpers);

		var notebook = new Notebook(userId, target, nativeLanguage, helpers, request.color(),
				notebooks.nextPosition(userId), clock.instant());
		try {
			return NotebookResponse.of(notebooks.saveAndFlush(notebook));
		}
		catch (DataIntegrityViolationException ex) {
			// Two simultaneous requests can both pass the check above; the unique constraint decides.
			if (ConstraintViolations.isViolationOf(ex, Notebook.LANGUAGES_CONSTRAINT)) {
				throw alreadyExists();
			}
			throw ex;
		}
	}

	List<NotebookResponse> reorder(Long userId, List<Long> orderedIds) {
		Map<Long, Notebook> active = new HashMap<>();
		notebooks.lockActive(userId).forEach(notebook -> active.put(notebook.getId(), notebook));
		if (!active.keySet().containsAll(orderedIds)) {
			throw notFound();
		}
		if (orderedIds.size() != active.size() || new HashSet<>(orderedIds).size() != active.size()) {
			throw new ApiException(HttpStatus.CONFLICT, "notebook_list_changed",
					"The order must contain every notebook exactly once");
		}
		for (int position = 0; position < orderedIds.size(); position++) {
			active.get(orderedIds.get(position)).moveTo(position);
		}
		notebooks.flush();
		return list(userId);
	}

	/** Repeating the request keeps the first deadline. */
	PendingDeletionResponse scheduleDeletion(Long userId, Long id) {
		Instant now = clock.instant();
		notebooks.scheduleDeletion(id, userId, now.plus(UNDO_PERIOD));
		return notebooks.findByIdAndUserId(id, userId)
			.filter(notebook -> notebook.getDeleteAfter() != null && notebook.getDeleteAfter().isAfter(now))
			.map(PendingDeletionResponse::of)
			.orElseThrow(NotebookService::notFound);
	}

	/** Repeating a successful undo succeeds again, in case its first response was lost. */
	NotebookResponse undoDeletion(Long userId, Long id) {
		notebooks.undoDeletion(id, userId, clock.instant());
		Notebook notebook = notebooks.findByIdAndUserId(id, userId).orElseThrow(NotebookService::notFound);
		if (notebook.getDeleteAfter() != null) {
			throw new ApiException(HttpStatus.GONE, "undo_expired", "The deletion can no longer be undone");
		}
		return NotebookResponse.of(notebook);
	}

	@Transactional(readOnly = true)
	List<PendingDeletionResponse> pendingDeletions(Long userId) {
		return notebooks.findPendingDeletion(userId, clock.instant())
			.stream()
			.map(PendingDeletionResponse::of)
			.toList();
	}

	int deleteExpired() {
		return notebooks.deleteExpired(clock.instant());
	}

	private Language language(String code, String field) {
		return languages.findById(code).orElseThrow(() -> invalid(field + ": unknown language"));
	}

	private static void requireDifferentLanguages(Language target, Language nativeLanguage, List<Language> helpers) {
		if (target.getCode().equals(nativeLanguage.getCode())) {
			throw invalid("nativeLanguage: must differ from the target language");
		}
		Set<String> used = new HashSet<>(Set.of(target.getCode(), nativeLanguage.getCode()));
		for (Language helper : helpers) {
			if (!used.add(helper.getCode())) {
				throw invalid("helperLanguages: each language can be used only once");
			}
		}
	}

	private void rejectSameSetup(Long userId, Language target, Language nativeLanguage, List<Language> helpers) {
		String helperKey = Notebook.helperKey(helpers);
		Instant now = clock.instant();
		notebooks.findSameSetup(userId, target, nativeLanguage, helperKey).ifPresent(existing -> {
			if (existing.getDeleteAfter() == null) {
				throw alreadyExists();
			}
			if (existing.getDeleteAfter().isAfter(now)) {
				throw new ApiException(HttpStatus.CONFLICT, "notebook_deletion_pending",
						"The same notebook is being deleted; undo the deletion or wait a few seconds");
			}
			// Already expired, only the cleanup job has not reached it yet.
			notebooks.delete(existing);
			notebooks.flush();
		});
	}

	private static ApiException alreadyExists() {
		return new ApiException(HttpStatus.CONFLICT, "notebook_exists",
				"A notebook with the same languages already exists");
	}

	static ApiException notFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "notebook_not_found", "Notebook not found");
	}

	private static ApiException invalid(String message) {
		return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "validation_error", message);
	}

}
