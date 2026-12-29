package com.vocafolio.entry;

import java.time.Clock;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import com.vocafolio.common.persistence.ConstraintViolations;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;

/** Finds the labels that other services put on their entries. Runs in the caller's transaction. */
@Component
class LabelSelection {

	private final LabelRepository labels;

	private final Clock clock;

	LabelSelection(LabelRepository labels, Clock clock) {
		this.labels = labels;
		this.clock = clock;
	}

	Label require(Long notebookId, LabelScope scope, Long id) {
		return labels.findByIdAndNotebookIdAndScope(id, notebookId, scope)
			.orElseThrow(EntryErrors::labelNotFound);
	}

	List<Label> resolve(Long notebookId, LabelScope scope, Collection<Long> ids) {
		Set<Long> wanted = new HashSet<>(ids);
		List<Label> found = wanted.isEmpty() ? List.of()
				: labels.findByIdInAndNotebookIdAndScope(wanted, notebookId, scope);
		if (found.size() != wanted.size()) {
			throw EntryErrors.invalidSelection("labelIds: unknown label");
		}
		return found;
	}

	Label findOrCreate(Long notebookId, LabelScope scope, String name, String color) {
		return labels.findByName(notebookId, scope.name(), name.strip())
			.orElseGet(() -> save(
					new Label(notebookId, scope, name, color, labels.nextPosition(notebookId, scope), clock.instant())));
	}

	Label save(Label label) {
		try {
			return labels.saveAndFlush(label);
		}
		catch (DataIntegrityViolationException ex) {
			if (ConstraintViolations.isViolationOf(ex, Label.NAME_CONSTRAINT)) {
				throw EntryErrors.labelExists();
			}
			throw ex;
		}
	}

}
