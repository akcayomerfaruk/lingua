package com.vocafolio.notebook;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

/** Every lookup takes the owner's id, so another user's notebook is simply not found. */
interface NotebookRepository extends JpaRepository<Notebook, Long> {

	@EntityGraph(attributePaths = { "targetLanguage", "nativeLanguage", "helperLanguages" })
	@Query("select n from Notebook n where n.userId = :userId and n.deleteAfter is null order by n.position, n.id")
	List<Notebook> findActive(Long userId);

	@EntityGraph(attributePaths = { "targetLanguage", "nativeLanguage", "helperLanguages" })
	@Query("select n from Notebook n where n.id = :id and n.userId = :userId and n.deleteAfter is null")
	Optional<Notebook> findActive(Long id, Long userId);

	@EntityGraph(attributePaths = { "targetLanguage", "nativeLanguage", "helperLanguages" })
	@Query("select n from Notebook n where n.userId = :userId and n.deleteAfter > :now order by n.deleteAfter, n.id")
	List<Notebook> findPendingDeletion(Long userId, Instant now);

	/** Locked in id order, so two simultaneous reorders wait for each other instead of mixing. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select n from Notebook n where n.userId = :userId and n.deleteAfter is null order by n.id")
	List<Notebook> lockActive(Long userId);

	Optional<Notebook> findByIdAndUserId(Long id, Long userId);

	@Query("""
			select n from Notebook n
			where n.userId = :userId and n.targetLanguage = :target and n.nativeLanguage = :nativeLanguage
			and n.helperKey = :helperKey""")
	Optional<Notebook> findSameSetup(Long userId, Language target, Language nativeLanguage, String helperKey);

	@Query("select coalesce(max(n.position), -1) + 1 from Notebook n where n.userId = :userId")
	int nextPosition(Long userId);

	@Modifying(clearAutomatically = true)
	@Query("""
			update Notebook n set n.deleteAfter = :deleteAfter
			where n.id = :id and n.userId = :userId and n.deleteAfter is null""")
	int scheduleDeletion(Long id, Long userId, Instant deleteAfter);

	/** The time check is part of the update, so undo and expiry cannot both win. */
	@Modifying(clearAutomatically = true)
	@Query("""
			update Notebook n set n.deleteAfter = null
			where n.id = :id and n.userId = :userId and n.deleteAfter > :now""")
	int undoDeletion(Long id, Long userId, Instant now);

	@Modifying(clearAutomatically = true)
	@Query("delete from Notebook n where n.deleteAfter <= :now")
	int deleteExpired(Instant now);

}
