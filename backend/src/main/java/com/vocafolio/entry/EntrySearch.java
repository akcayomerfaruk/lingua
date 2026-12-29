package com.vocafolio.entry;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The parts of the list queries that are the same for words and topics. */
@Repository
class EntrySearch {

	private final JdbcClient jdbc;

	EntrySearch(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Counts the matches, then lets {@code fetch} read the rows with :limit and :offset set. */
	<T> EntryPage<T> page(EntryFilter filter, int requestedPage, int pageSize,
			Function<Map<String, Object>, List<T>> fetch) {
		long total = jdbc.sql("select count(*) from " + filter.table().table() + " e where " + filter.where())
			.params(filter.params())
			.query(Long.class)
			.single();
		int totalPages = (int) Math.max(1, Math.ceilDiv(total, pageSize));
		// Deleting the last entry of the last page must not leave the user on an empty page.
		int page = Math.min(requestedPage, totalPages);
		filter.params().put("limit", pageSize);
		filter.params().put("offset", (page - 1) * pageSize);
		return new EntryPage<>(fetch.apply(filter.params()), page, pageSize, total, totalPages);
	}

	StatusCounts counts(EntryTable table, Long notebookId) {
		Map<LearningStatus, Long> counts = new EnumMap<>(LearningStatus.class);
		jdbc.sql("select learning_status, count(*) from " + table.table()
				+ " where notebook_id = :notebookId group by learning_status")
			.param("notebookId", notebookId)
			.query(rs -> {
				counts.put(LearningStatus.valueOf(rs.getString(1)), rs.getLong(2));
			});
		long total = counts.values().stream().mapToLong(Long::longValue).sum();
		return new StatusCounts(total, counts.getOrDefault(LearningStatus.NEW, 0L),
				counts.getOrDefault(LearningStatus.LEARNING, 0L), counts.getOrDefault(LearningStatus.REVIEWING, 0L),
				counts.getOrDefault(LearningStatus.LEARNED, 0L));
	}

}
