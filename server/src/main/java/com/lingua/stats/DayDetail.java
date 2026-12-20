package com.lingua.stats;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import com.lingua.entry.EntryKind;

record DayDetail(LocalDate day, Group learned, Group reviewed) {

	/** {@code total} also counts deleted entries, which can no longer be listed. */
	record Group(int total, List<Item> entries) {
	}

	/** {@code partOfSpeech} is null for a topic; {@code studiedAt} is the last time on that day. */
	record Item(EntryKind kind, Long id, String name, String detail, String partOfSpeech, String level,
			Instant studiedAt) {
	}

}
