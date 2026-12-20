package com.lingua.entry;

/** The allowed orders. Only these fixed texts reach the query, never the request's own text. */
enum WordSort {

	CREATED_ASC("w.created_at, w.id"),

	CREATED_DESC("w.created_at desc, w.id desc"),

	TERM_ASC("w.term collate \"und-x-icu\", w.id"),

	TERM_DESC("w.term collate \"und-x-icu\" desc, w.id desc"),

	LEVEL_ASC("w.level nulls last, w.term collate \"und-x-icu\", w.id"),

	LEVEL_DESC("w.level desc nulls last, w.term collate \"und-x-icu\", w.id");

	private final String sql;

	WordSort(String sql) {
		this.sql = sql;
	}

	String sql() {
		return sql;
	}

}
