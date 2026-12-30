package com.vocafolio.entry;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.Version;

/** What words and topics have in common: their notebook, level, learning state and version. */
@MappedSuperclass
abstract class Entry {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	private UUID uid;

	private Long notebookId;

	@Enumerated(EnumType.STRING)
	private Level level;

	@Enumerated(EnumType.STRING)
	private LearningStatus learningStatus = LearningStatus.NEW;

	private int reviewStage;

	private LocalDate nextReviewDate;

	private Instant learnedAt;

	private Instant createdAt;

	private Instant updatedAt;

	@Version
	private Long version;

	protected Entry() {
	}

	protected Entry(Long notebookId, Instant now) {
		this.uid = UUID.randomUUID();
		this.notebookId = notebookId;
		this.createdAt = now;
	}

	protected final void change(Level level, Instant now) {
		this.level = level;
		this.updatedAt = now;
	}

	/**
	 * A status chosen by hand starts the entry over; the other two statuses are earned in a lesson.
	 * The time it was first learned stays, because statistics count it.
	 */
	final void chooseStatus(LearningStatus status, Instant now) {
		if (status == this.learningStatus) {
			return;
		}
		if (status == LearningStatus.REVIEWING || status == LearningStatus.LEARNED) {
			throw EntryErrors.completeLearningFirst();
		}
		apply(ReviewSchedule.startingOver(status), now);
	}

	final void startLearning(Instant now) {
		if (learningStatus == LearningStatus.NEW) {
			apply(ReviewSchedule.startingOver(LearningStatus.LEARNING), now);
		}
	}

	final void finishStudy(LocalDate day, Instant now) {
		apply(schedule().afterStudyOn(day), now);
		if (this.learnedAt == null) {
			this.learnedAt = now;
		}
	}

	final ReviewSchedule schedule() {
		return new ReviewSchedule(learningStatus, reviewStage, nextReviewDate);
	}

	private void apply(ReviewSchedule schedule, Instant now) {
		this.learningStatus = schedule.status();
		this.reviewStage = schedule.stage();
		this.nextReviewDate = schedule.nextReview();
		this.updatedAt = now;
	}

	/** Catches a form opened before a newer edit. @Version catches two edits at the same moment. */
	final void requireVersion(Long expected) {
		if (expected == null) {
			throw EntryErrors.validation("version: required for an update");
		}
		if (!expected.equals(this.version)) {
			throw EntryErrors.entryChanged();
		}
	}

	Long getId() {
		return id;
	}

	UUID getUid() {
		return uid;
	}

	Long getNotebookId() {
		return notebookId;
	}

	Level getLevel() {
		return level;
	}

	LearningStatus getLearningStatus() {
		return learningStatus;
	}

	int getReviewStage() {
		return reviewStage;
	}

	LocalDate getNextReviewDate() {
		return nextReviewDate;
	}

	Instant getLearnedAt() {
		return learnedAt;
	}

	Instant getCreatedAt() {
		return createdAt;
	}

	Instant getUpdatedAt() {
		return updatedAt;
	}

	Long getVersion() {
		return version;
	}

}
