package com.vocafolio.practice;

import java.util.Collection;
import java.util.List;
import java.util.Locale;

import com.vocafolio.common.WordCount;
import com.vocafolio.notebook.NotebookAccess;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Lists the kept sessions, finished or not. */
@Service
class PracticeHistory {

	private final NotebookAccess notebooks;

	private final JdbcClient jdbc;

	PracticeHistory(NotebookAccess notebooks, JdbcClient jdbc) {
		this.notebooks = notebooks;
		this.jdbc = jdbc;
	}

	/** {@code query} is searched in the titles. A page past the last shows the last. */
	@Transactional(readOnly = true)
	PracticeResponses.HistoryPage page(Long userId, Long notebookId, Collection<String> modes, String query, int page,
			int size, boolean oldestFirst) {
		notebooks.require(userId, notebookId);
		String[] wanted = modes.stream().map(mode -> mode.toUpperCase(Locale.ROOT)).toArray(String[]::new);
		String search = query.strip();
		String where = """
				where notebook_id = :notebookId and kept and mode = any(:modes)
				  and (:search = '' or strpos(search_key(title), search_key(:search)) > 0)""";
		int total = jdbc.sql("select count(*) from practice_sessions " + where)
			.param("notebookId", notebookId)
			.param("modes", wanted)
			.param("search", search)
			.query(Integer.class)
			.single();
		int shown = Math.min(page, Math.max(1, (total + size - 1) / size));
		String order = oldestFirst ? "created_at, id" : "created_at desc, id desc";
		List<PracticeResponses.HistoryItem> items = jdbc.sql("""
				select id, mode, status, title, excerpt, created_at, updated_at, state ->> 'topic' as topic,
				       state ->> 'level' as level, cast(state ->> 'speaking_duration_ms' as int) as spoken,
				       case when mode in ('CHAT', 'SPEAKING') then null when mode = 'WRITING' then state ->> 'draft'
				       else coalesce(state #>> '{material,passage}', state ->> 'input_material') end as text,
				       (select count(*) from jsonb_array_elements(state -> 'messages') as message
				        where message ->> 'text' ~ '\\S') as messages
				from practice_sessions %s order by %s limit :limit offset :offset""".formatted(where, order))
			.param("notebookId", notebookId)
			.param("modes", wanted)
			.param("search", search)
			.param("limit", size)
			.param("offset", (shown - 1) * size)
			.query((rs, row) -> {
				boolean chat = "CHAT".equals(rs.getString("mode"));
				boolean speaking = "SPEAKING".equals(rs.getString("mode"));
				return new PracticeResponses.HistoryItem(rs.getLong("id"),
						rs.getString("mode").toLowerCase(Locale.ROOT),
						rs.getString("status").toLowerCase(Locale.ROOT), rs.getString("topic"), rs.getString("title"),
					 rs.getString("level"), rs.getString("excerpt"),
						chat || speaking ? null : WordCount.of(rs.getString("text")), chat ? rs.getInt("messages") : null,
						speaking ? rs.getObject("spoken", Integer.class) : null,
						rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("updated_at").toInstant());
			})
			.list();
		return new PracticeResponses.HistoryPage(items, total, shown, size);
	}

}
