package com.vocafolio.entry;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.NativeQuery;
import org.springframework.data.jpa.repository.Query;

interface TopicRepository extends JpaRepository<Topic, Long> {

	Optional<Topic> findByIdAndNotebookId(Long id, Long notebookId);

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select t from Topic t where t.id = :id and t.notebookId = :notebookId")
	Optional<Topic> lockByIdAndNotebookId(Long id, Long notebookId);

	List<Topic> findByNotebookIdOrderByCreatedAtAscIdAsc(Long notebookId);

	@Query("select t.title from Topic t where t.notebookId = :notebookId")
	List<String> findTitles(Long notebookId);

	@Modifying(clearAutomatically = true)
	@NativeQuery("insert into topic_labels (topic_id, label_id) values (:topicId, :labelId) on conflict do nothing")
	int attachLabel(Long topicId, Long labelId);

	@Modifying(clearAutomatically = true)
	@NativeQuery("delete from topic_labels where topic_id = :topicId and label_id = :labelId")
	int detachLabel(Long topicId, Long labelId);

	/** Marks the topic as changed, so a form opened before the change cannot overwrite it. */
	@Modifying(clearAutomatically = true)
	@Query("update Topic t set t.version = t.version + 1, t.updatedAt = :now where t.id = :id")
	void touch(Long id, Instant now);

}
