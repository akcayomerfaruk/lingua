package com.vocafolio.entry;

import java.time.LocalDate;
import java.util.List;

import com.vocafolio.account.UserCalendar;
import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.notebook.NotebookInfo;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class AgendaService {

	private final NotebookAccess notebooks;

	private final UserCalendar calendar;

	private final EntrySearch entries;

	private final JdbcClient jdbc;

	AgendaService(NotebookAccess notebooks, UserCalendar calendar, EntrySearch entries, JdbcClient jdbc) {
		this.notebooks = notebooks;
		this.calendar = calendar;
		this.entries = entries;
		this.jdbc = jdbc;
	}

	@Transactional(readOnly = true)
	AgendaResponse agenda(Long userId, Long notebookId) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		LocalDate today = calendar.today(userId);
		return new AgendaResponse(today, due(notebook, EntryTable.WORDS, today),
				due(notebook, EntryTable.TOPICS, today), learning(notebook, EntryTable.WORDS),
				learning(notebook, EntryTable.TOPICS));
	}

	private AgendaResponse.Group due(NotebookInfo notebook, EntryTable table, LocalDate today) {
		return group(notebook, new EntryFilter(table, notebook.id()).dueOn(today), EntrySort.DUE_ASC);
	}

	private AgendaResponse.Group learning(NotebookInfo notebook, EntryTable table) {
		return group(notebook, new EntryFilter(table, notebook.id()).statuses(List.of(LearningStatus.LEARNING)),
				EntrySort.TERM_ASC);
	}

	private AgendaResponse.Group group(NotebookInfo notebook, EntryFilter filter, EntrySort sort) {
		EntryTable table = filter.table();
		var page = entries.page(filter, 1, 1, params -> {
			params.put("nativeLanguage", notebook.nativeLanguage());
			return jdbc.sql("""
					select e.id, e.%s as name, %s as detail, e.level, e.next_review_date
					from %s e where %s order by %s limit :limit offset :offset""".formatted(table.nameColumn(),
					table.detail(), table.table(), filter.where(), sort.sql(table)))
				.params(params)
				.query((rs, row) -> new AgendaResponse.Item(rs.getLong("id"), rs.getString("name"),
						rs.getString("detail"),
						rs.getString("level") == null ? null : Level.valueOf(rs.getString("level")),
						rs.getObject("next_review_date", LocalDate.class)))
				.list();
		});
		return new AgendaResponse.Group(page.total(), page.items().isEmpty() ? null : page.items().getFirst());
	}

}
