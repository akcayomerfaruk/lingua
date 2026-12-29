package com.vocafolio.entry;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The topic list shows whole topics, so SQL only picks and orders the ids and JPA loads them. */
@Repository
class TopicSearch {

	private final EntrySearch entries;

	private final TopicRepository topics;

	private final JdbcClient jdbc;

	TopicSearch(EntrySearch entries, TopicRepository topics, JdbcClient jdbc) {
		this.entries = entries;
		this.topics = topics;
		this.jdbc = jdbc;
	}

	EntryPage<TopicResponse> page(Long notebookId, TopicQuery query, LocalDate today) {
		var filter = new EntryFilter(EntryTable.TOPICS, notebookId).search(query.search())
			.statuses(query.statuses())
			.levels(query.levels())
			.labels(query.labelIds());
		if (query.due()) {
			filter.dueOn(today);
		}
		return entries.page(filter, query.page(), query.pageSize(), params -> {
			List<Long> ids = jdbc.sql("select e.id from topics e where %s order by %s limit :limit offset :offset"
				.formatted(filter.where(), query.sort().sql(EntryTable.TOPICS)))
				.params(params)
				.query(Long.class)
				.list();
			Map<Long, Topic> byId = topics.findAllById(ids)
				.stream()
				.collect(Collectors.toMap(Topic::getId, Function.identity()));
			return ids.stream().map(byId::get).map(TopicResponse::of).toList();
		});
	}

	StatusCounts counts(Long notebookId) {
		return entries.counts(EntryTable.TOPICS, notebookId);
	}

}
