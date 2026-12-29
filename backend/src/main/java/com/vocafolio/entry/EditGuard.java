package com.vocafolio.entry;

/** Lets the lesson module have a say before a word or topic is edited, without this module knowing it. */
public interface EditGuard {

	/**
	 * Runs in the transaction of the edit and refuses it by throwing.
	 * @param choice null if the user was not asked yet
	 */
	void beforeEdit(Long notebookId, EntryKind kind, Long entryId, EntryContent.Content before,
			EntryContent.Content after, ProgressChoice choice);

}
