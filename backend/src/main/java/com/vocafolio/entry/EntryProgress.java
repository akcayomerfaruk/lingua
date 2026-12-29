package com.vocafolio.entry;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** How studying moves an entry forward. Always part of the caller's transaction. */
@Component
@Transactional(propagation = Propagation.MANDATORY)
public class EntryProgress {

	private final WordRepository words;

	private final TopicRepository topics;

	EntryProgress(WordRepository words, TopicRepository topics) {
		this.words = words;
		this.topics = topics;
	}

	/** What is being studied; {@code review} is false for the first lesson. */
	public record Studied(UUID uid, boolean review) {
	}

	/** Opening a lesson makes a new entry one that is being learned. Locks the entry. */
	public void startLearning(Long notebookId, EntryKind kind, Long id, Instant now) {
		find(notebookId, kind, id).startLearning(now);
	}

	/** Keeps other transactions from finishing a lesson for the same entry at the same time. */
	public Studied lock(Long notebookId, EntryKind kind, Long id) {
		Entry entry = find(notebookId, kind, id);
		return new Studied(entry.getUid(), entry.schedule().isReview());
	}

	public void advance(Long notebookId, EntryKind kind, Long id, LocalDate day, Instant now) {
		find(notebookId, kind, id).finishStudy(day, now);
	}

	private Entry find(Long notebookId, EntryKind kind, Long id) {
		return switch (kind) {
			case WORD -> words.lockByIdAndNotebookId(id, notebookId).orElseThrow(EntryErrors::wordNotFound);
			case TOPIC -> topics.lockByIdAndNotebookId(id, notebookId).orElseThrow(EntryErrors::topicNotFound);
		};
	}

}
