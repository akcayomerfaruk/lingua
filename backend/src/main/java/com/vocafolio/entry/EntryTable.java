package com.vocafolio.entry;

/** The names by which the shared list queries tell words and topics apart. */
enum EntryTable {

	WORDS("words", "term", "word_labels", "word_id", """
			exists (select 1 from word_meanings m where m.word_id = e.id
			        and position(search_key(:search) in search_key(m.value)) > 0)""",
			"(select m.value from word_meanings m where m.word_id = e.id and m.language_code = :nativeLanguage)"),

	TOPICS("topics", "title", "topic_labels", "topic_id", """
			position(search_key(:search) in search_key(e.description)) > 0
			or exists (select 1 from topic_labels x join labels l on l.id = x.label_id where x.topic_id = e.id
			           and position(search_key(:search) in search_key(l.name)) > 0)""", "e.description");

	private final String table;

	private final String nameColumn;

	private final String labelTable;

	private final String labelTableId;

	private final String alsoSearched;

	private final String detail;

	EntryTable(String table, String nameColumn, String labelTable, String labelTableId, String alsoSearched,
			String detail) {
		this.table = table;
		this.nameColumn = nameColumn;
		this.labelTable = labelTable;
		this.labelTableId = labelTableId;
		this.alsoSearched = alsoSearched;
		this.detail = detail;
	}

	String table() {
		return table;
	}

	String nameColumn() {
		return nameColumn;
	}

	/** The line under the name; a word's uses the :nativeLanguage parameter. */
	String detail() {
		return detail;
	}

	/** position() has no wildcards, so "%" and "_" are ordinary characters. */
	String searchCondition() {
		return "(position(search_key(:search) in search_key(e." + nameColumn + ")) > 0 or " + alsoSearched + ")";
	}

	String labelCondition() {
		return "exists (select 1 from " + labelTable + " x where x." + labelTableId
				+ " = e.id and x.label_id in (:labelIds))";
	}

}
