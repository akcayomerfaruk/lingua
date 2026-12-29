package com.vocafolio.lesson;

import java.util.Optional;

import com.vocafolio.entry.EntryKind;

import org.springframework.data.jpa.repository.JpaRepository;

interface LessonRepository extends JpaRepository<Lesson, Long> {

	Optional<Lesson> findByIdAndNotebookId(Long id, Long notebookId);

	Optional<Lesson> findByWordIdAndNotebookId(Long wordId, Long notebookId);

	Optional<Lesson> findByTopicIdAndNotebookId(Long topicId, Long notebookId);

	default Optional<Lesson> findByEntry(Long notebookId, EntryKind kind, Long entryId) {
		return kind == EntryKind.WORD ? findByWordIdAndNotebookId(entryId, notebookId)
				: findByTopicIdAndNotebookId(entryId, notebookId);
	}

}
