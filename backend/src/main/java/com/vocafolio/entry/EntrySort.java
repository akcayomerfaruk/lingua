package com.vocafolio.entry;

/** The allowed orders. Only these fixed texts reach the query, never the request's own text. */
enum EntrySort {

	CREATED_ASC("e.created_at, e.id"),

	CREATED_DESC("e.created_at desc, e.id desc"),

	TERM_ASC("%s, e.id"),

	TERM_DESC("%s desc, e.id desc"),

	LEVEL_ASC("e.level nulls last, %s, e.id"),

	LEVEL_DESC("e.level desc nulls last, %s, e.id"),

	/** Longest overdue first. */
	DUE_ASC("e.next_review_date nulls last, %s, e.id");

	private final String sql;

	EntrySort(String sql) {
		this.sql = sql;
	}

	String sql(EntryTable table) {
		return sql.formatted("e." + table.nameColumn() + " collate \"und-x-icu\"");
	}

}
