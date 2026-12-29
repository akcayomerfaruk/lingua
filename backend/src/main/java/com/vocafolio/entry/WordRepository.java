package com.vocafolio.entry;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.NativeQuery;
import org.springframework.data.jpa.repository.Query;

interface WordRepository extends JpaRepository<Word, Long> {

	Optional<Word> findByIdAndNotebookId(Long id, Long notebookId);

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select w from Word w where w.id = :id and w.notebookId = :notebookId")
	Optional<Word> lockByIdAndNotebookId(Long id, Long notebookId);

	List<Word> findByIdInAndNotebookId(Collection<Long> ids, Long notebookId);

	List<Word> findByNotebookIdOrderByCreatedAtAscIdAsc(Long notebookId);

	@Modifying(clearAutomatically = true)
	@NativeQuery("insert into word_labels (word_id, label_id) values (:wordId, :labelId) on conflict do nothing")
	int attachLabel(Long wordId, Long labelId);

	@Modifying(clearAutomatically = true)
	@NativeQuery("delete from word_labels where word_id = :wordId and label_id = :labelId")
	int detachLabel(Long wordId, Long labelId);

	/** Marks the word as changed, so a form opened before the change cannot overwrite it. */
	@Modifying(clearAutomatically = true)
	@Query("update Word w set w.version = w.version + 1, w.updatedAt = :now where w.id = :id")
	void touch(Long id, Instant now);

}
