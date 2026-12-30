package com.vocafolio.entry;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import com.vocafolio.common.error.ApiException;
import com.vocafolio.notebook.NotebookAccess;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Adds many topics at once, in the same way as {@link WordImportService}. A title that is already
 * there is skipped, so importing the same file twice adds nothing.
 */
@Service
class TopicImportService {

	private final NotebookAccess notebooks;

	private final TopicRepository topics;

	private final NewEntries newEntries;

	private final LabelSelection labels;

	private final RowValidator validator;

	private final Clock clock;

	TopicImportService(NotebookAccess notebooks, TopicRepository topics, NewEntries newEntries,
			LabelSelection labels, RowValidator validator, Clock clock) {
		this.notebooks = notebooks;
		this.topics = topics;
		this.newEntries = newEntries;
		this.labels = labels;
		this.validator = validator;
		this.clock = clock;
	}

	@Transactional
	TopicImportResponse importRows(Long userId, Long notebookId, TopicImportRequest request) {
		notebooks.require(userId, notebookId);
		Set<String> titles = new HashSet<>();
		topics.findTitles(notebookId).forEach(title -> titles.add(key(title)));

		List<TopicImportRequest.Row> accepted = new ArrayList<>();
		List<ImportError> errors = new ArrayList<>();
		int skipped = 0;
		for (int i = 0; i < request.rows().size(); i++) {
			TopicImportRequest.Row row = request.rows().get(i);
			try {
				check(row);
			}
			catch (ApiException ex) {
				errors.add(ImportError.of(i, ex));
				continue;
			}
			if (titles.add(key(row.title()))) {
				accepted.add(row);
			}
			else {
				skipped++;
			}
		}

		Map<String, Label> labelsByName = labels(notebookId, accepted);
		Instant now = clock.instant();
		newEntries.addTopics(accepted.stream()
			.map(row -> new Topic(notebookId, row.title(), row.description(), row.level(),
					row.labels().stream().map(name -> labelsByName.get(key(name))).toList(), now))
			.toList());
		return new TopicImportResponse(accepted.size(), skipped, errors);
	}

	private void check(TopicImportRequest.Row row) {
		validator.check(row);
		if (row.description() == null || row.description().isBlank()) {
			throw EntryErrors.missingDescription();
		}
	}

	private Map<String, Label> labels(Long notebookId, List<TopicImportRequest.Row> rows) {
		Map<String, Label> byName = new HashMap<>();
		for (TopicImportRequest.Row row : rows) {
			for (String name : row.labels()) {
				byName.computeIfAbsent(key(name),
						key -> labels.findOrCreate(notebookId, LabelScope.TOPIC, name, null));
			}
		}
		return byName;
	}

	private static String key(String text) {
		return text.strip().toLowerCase(Locale.ROOT);
	}

}
