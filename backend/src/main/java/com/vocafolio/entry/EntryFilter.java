package com.vocafolio.entry;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Collects the conditions of one list query on the table alias {@code e}. The text holds only
 * fixed conditions; every value from the request becomes a parameter.
 */
final class EntryFilter {

	private final EntryTable table;

	private final List<String> conditions = new ArrayList<>();

	private final Map<String, Object> params = new HashMap<>();

	EntryFilter(EntryTable table, Long notebookId) {
		this.table = table;
		conditions.add("e.notebook_id = :notebookId");
		params.put("notebookId", notebookId);
	}

	EntryFilter search(String text) {
		if (!text.isEmpty()) {
			conditions.add(table.searchCondition());
			params.put("search", text);
		}
		return this;
	}

	EntryFilter statuses(List<LearningStatus> statuses) {
		return choice("e.learning_status in (:statuses)", "statuses", names(statuses));
	}

	/** Reviews whose day has come, including the overdue ones. */
	EntryFilter dueOn(LocalDate day) {
		conditions.add("e.learning_status = 'REVIEWING' and e.next_review_date <= :day");
		params.put("day", day);
		return this;
	}

	EntryFilter levels(List<Level> levels) {
		return choice("e.level in (:levels)", "levels", names(levels));
	}

	EntryFilter partsOfSpeech(List<PartOfSpeech> partsOfSpeech) {
		return choice("e.part_of_speech in (:partsOfSpeech)", "partsOfSpeech", names(partsOfSpeech));
	}

	EntryFilter labels(List<Long> labelIds) {
		return choice(table.labelCondition(), "labelIds", labelIds);
	}

	EntryTable table() {
		return table;
	}

	String where() {
		return String.join(" and ", conditions);
	}

	Map<String, Object> params() {
		return params;
	}

	private EntryFilter choice(String condition, String name, Collection<?> values) {
		if (!values.isEmpty()) {
			conditions.add(condition);
			params.put(name, values);
		}
		return this;
	}

	private static List<String> names(List<? extends Enum<?>> values) {
		return values.stream().<String>map(Enum::name).toList();
	}

}
