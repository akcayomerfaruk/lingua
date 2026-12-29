package com.vocafolio.entry;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.NativeQuery;
import org.springframework.data.jpa.repository.Query;

interface LabelRepository extends JpaRepository<Label, Long> {

	List<Label> findByNotebookIdAndScopeOrderByPositionAscIdAsc(Long notebookId, LabelScope scope);

	Optional<Label> findByIdAndNotebookId(Long id, Long notebookId);

	Optional<Label> findByIdAndNotebookIdAndScope(Long id, Long notebookId, LabelScope scope);

	List<Label> findByIdInAndNotebookIdAndScope(Collection<Long> ids, Long notebookId, LabelScope scope);

	/** Compares names exactly as the unique index does. */
	@NativeQuery("""
			select * from labels where notebook_id = :notebookId and scope = :scope
			and lower(name collate "und-x-icu") = lower(:name collate "und-x-icu")""")
	Optional<Label> findByName(Long notebookId, String scope, String name);

	/** Locked in id order, so two simultaneous reorders wait for each other instead of mixing. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select l from Label l where l.notebookId = :notebookId and l.scope = :scope order by l.id")
	List<Label> lockAll(Long notebookId, LabelScope scope);

	@Query("""
			select coalesce(max(l.position), -1) + 1 from Label l
			where l.notebookId = :notebookId and l.scope = :scope""")
	int nextPosition(Long notebookId, LabelScope scope);

}
