package com.lingua.entry;

import java.time.Clock;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;

import com.lingua.common.persistence.ConstraintViolations;
import com.lingua.notebook.NotebookAccess;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
class LabelService {

	private final NotebookAccess notebooks;

	private final LabelRepository labels;

	private final Clock clock;

	LabelService(NotebookAccess notebooks, LabelRepository labels, Clock clock) {
		this.notebooks = notebooks;
		this.labels = labels;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	List<LabelResponse> list(Long userId, Long notebookId, LabelScope scope) {
		notebooks.require(userId, notebookId);
		return ordered(notebookId, scope);
	}

	LabelResponse create(Long userId, Long notebookId, LabelScope scope, LabelRequest request) {
		notebooks.require(userId, notebookId);
		return save(new Label(notebookId, scope, request.name(), request.color(),
				labels.nextPosition(notebookId, scope), clock.instant()));
	}

	LabelResponse update(Long userId, Long notebookId, Long id, LabelRequest request) {
		Label label = find(userId, notebookId, id);
		label.change(request.name(), request.color());
		return save(label);
	}

	/** The database removes the label from its words and topics; the entries themselves stay. */
	void delete(Long userId, Long notebookId, Long id) {
		labels.delete(find(userId, notebookId, id));
	}

	List<LabelResponse> reorder(Long userId, Long notebookId, LabelScope scope, List<Long> orderedIds) {
		notebooks.require(userId, notebookId);
		Map<Long, Label> existing = new HashMap<>();
		labels.lockAll(notebookId, scope).forEach(label -> existing.put(label.getId(), label));
		if (!existing.keySet().containsAll(orderedIds)) {
			throw EntryErrors.labelNotFound();
		}
		if (orderedIds.size() != existing.size() || new HashSet<>(orderedIds).size() != existing.size()) {
			throw EntryErrors.labelListChanged();
		}
		for (int position = 0; position < orderedIds.size(); position++) {
			existing.get(orderedIds.get(position)).moveTo(position);
		}
		labels.flush();
		return ordered(notebookId, scope);
	}

	private List<LabelResponse> ordered(Long notebookId, LabelScope scope) {
		return labels.findByNotebookIdAndScopeOrderByPositionAscIdAsc(notebookId, scope)
			.stream()
			.map(LabelResponse::of)
			.toList();
	}

	private Label find(Long userId, Long notebookId, Long id) {
		notebooks.require(userId, notebookId);
		return labels.findByIdAndNotebookId(id, notebookId).orElseThrow(EntryErrors::labelNotFound);
	}

	private LabelResponse save(Label label) {
		try {
			return LabelResponse.of(labels.saveAndFlush(label));
		}
		catch (DataIntegrityViolationException ex) {
			if (ConstraintViolations.isViolationOf(ex, Label.NAME_CONSTRAINT)) {
				throw EntryErrors.labelExists();
			}
			throw ex;
		}
	}

}
