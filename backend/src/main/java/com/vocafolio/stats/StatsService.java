package com.vocafolio.stats;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.vocafolio.account.UserCalendar;
import com.vocafolio.entry.EntryKind;
import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.notebook.NotebookInfo;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read-only counts over the study and practice records. */
@Service
@Transactional(readOnly = true)
class StatsService {

	private final NotebookAccess notebooks;

	private final UserCalendar calendar;

	private final JdbcClient jdbc;

	StatsService(NotebookAccess notebooks, UserCalendar calendar, JdbcClient jdbc) {
		this.notebooks = notebooks;
		this.calendar = calendar;
		this.jdbc = jdbc;
	}

	/** Every day from the first study or practice to today; days without either are zero. */
	List<DailyCount> daily(Long userId, Long notebookId) {
		notebooks.require(userId, notebookId);
		Map<LocalDate, DailyCount> studied = jdbc.sql("""
				select study_day, sum(learned) as learned, sum(reviewed) as reviewed, sum(practiced) as practiced
				from (select study_day,
				             count(distinct entry_uid) filter (where mode = 'LEARN') as learned,
				             count(distinct entry_uid) filter (where mode = 'REVIEW') as reviewed,
				             0 as practiced
				      from study_records where notebook_id = :notebookId group by study_day
				      union all
				      select study_day, 0, 0, count(*) from practice_records
				      where notebook_id = :notebookId group by study_day) days
				group by study_day""")
			.param("notebookId", notebookId)
			.query((rs, row) -> new DailyCount(rs.getObject("study_day", LocalDate.class), rs.getInt("learned"),
					rs.getInt("reviewed"), rs.getInt("practiced")))
			.stream()
			.collect(Collectors.toMap(DailyCount::day, Function.identity()));

		LocalDate today = calendar.today(userId);
		LocalDate first = studied.keySet().stream().min(LocalDate::compareTo).orElse(today);
		List<DailyCount> days = new ArrayList<>();
		for (LocalDate day = first; !day.isAfter(today); day = day.plusDays(1)) {
			days.add(studied.getOrDefault(day, new DailyCount(day, 0, 0, 0)));
		}
		return days;
	}

	DayDetail day(Long userId, Long notebookId, LocalDate day) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		return new DayDetail(day, group(notebook, day, "LEARN"), group(notebook, day, "REVIEW"),
				practices(notebook.id(), day));
	}

	/** Every practice of that day, in the order it was done. */
	private List<DayDetail.Practice> practices(Long notebookId, LocalDate day) {
		return jdbc.sql("""
				select lower(mode) as mode, occurred_at from practice_records
				where notebook_id = :notebookId and study_day = :day
				order by occurred_at, event_key""")
			.param("notebookId", notebookId)
			.param("day", day)
			.query((rs, row) -> new DayDetail.Practice(rs.getString("mode"),
					rs.getTimestamp("occurred_at").toInstant()))
			.list();
	}

	private DayDetail.Group group(NotebookInfo notebook, LocalDate day, String mode) {
		// A deleted entry finds no partner in the joins: it adds to the total but has no id.
		List<DayDetail.Item> all = jdbc.sql("""
				select r.entry_kind, coalesce(w.id, t.id) as id, coalesce(w.term, t.title) as name,
				       coalesce(m.value, t.description) as detail, lower(w.part_of_speech) as part_of_speech,
				       coalesce(w.level, t.level) as level, r.studied_at
				from (select entry_kind, entry_uid, max(occurred_at) as studied_at from study_records
				      where notebook_id = :notebookId and study_day = :day and mode = :mode
				      group by entry_kind, entry_uid) r
				left join words w on r.entry_kind = 'WORD' and w.uid = r.entry_uid
				left join word_meanings m on m.word_id = w.id and m.language_code = :nativeLanguage
				left join topics t on r.entry_kind = 'TOPIC' and t.uid = r.entry_uid
				order by r.studied_at, id""")
			.param("notebookId", notebook.id())
			.param("day", day)
			.param("mode", mode)
			.param("nativeLanguage", notebook.nativeLanguage())
			.query((rs, row) -> new DayDetail.Item(EntryKind.valueOf(rs.getString("entry_kind")),
					rs.getObject("id", Long.class), rs.getString("name"), rs.getString("detail"),
					rs.getString("part_of_speech"), rs.getString("level"), rs.getTimestamp("studied_at").toInstant()))
			.list();
		return new DayDetail.Group(all.size(), all.stream().filter(item -> Objects.nonNull(item.id())).toList());
	}

}
