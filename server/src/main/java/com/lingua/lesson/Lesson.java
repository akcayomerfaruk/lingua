package com.lingua.lesson;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.lingua.entry.EntryKind;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** The one lesson of a word or topic: reusable teaching, and the exercises of the current attempt. */
@Entity
@Table(name = "lessons")
class Lesson {

	private static final int REMEMBERED_SENTENCES = 200;

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	private Long notebookId;

	private Long wordId;

	private Long topicId;

	@JdbcTypeCode(SqlTypes.JSON)
	private LessonSource source;

	@JdbcTypeCode(SqlTypes.JSON)
	private Teaching teaching;

	@JdbcTypeCode(SqlTypes.JSON)
	private List<Example> examples;

	@JdbcTypeCode(SqlTypes.JSON)
	private Exercises exercises;

	@JdbcTypeCode(SqlTypes.JSON)
	private List<String> usedSentences = List.of();

	private UUID attemptId;

	private boolean exercisesReady;

	private Instant createdAt;

	private Instant updatedAt;

	@Version
	private Long version;

	protected Lesson() {
	}

	Lesson(Long notebookId, EntryKind kind, Long entryId, LessonSource source, LessonDraft draft, Instant now) {
		this.notebookId = notebookId;
		this.wordId = kind == EntryKind.WORD ? entryId : null;
		this.topicId = kind == EntryKind.TOPIC ? entryId : null;
		this.createdAt = now;
		replaceMaterial(source, draft, now);
	}

	/** The entry was edited: everything is new, and so is the attempt. */
	final void replaceMaterial(LessonSource source, LessonDraft draft, Instant now) {
		this.source = source;
		this.teaching = draft.teaching();
		this.examples = draft.examples();
		this.exercises = draft.exercises();
		this.attemptId = UUID.randomUUID();
		this.exercisesReady = true;
		this.updatedAt = now;
	}

	/** Keeps the teaching, so the lesson opens at once; new exercises follow while it is read. */
	void startNewAttempt(Instant now) {
		if (exercisesReady) {
			List<String> used = new ArrayList<>(usedSentences);
			used.addAll(exercises.sentences());
			this.usedSentences = List.copyOf(used.subList(Math.max(0, used.size() - REMEMBERED_SENTENCES), used.size()));
		}
		this.attemptId = UUID.randomUUID();
		this.exercisesReady = false;
		this.updatedAt = now;
	}

	void prepareExercises(Exercises exercises, Instant now) {
		this.exercises = exercises;
		this.exercisesReady = true;
		this.updatedAt = now;
	}

	/** What new exercises must not repeat. */
	List<String> knownSentences() {
		List<String> known = new ArrayList<>(usedSentences);
		examples.forEach(example -> known.add(example.sentence()));
		return known;
	}

	boolean isWrittenFor(LessonSource source) {
		return this.source.equals(source);
	}

	EntryKind getKind() {
		return wordId != null ? EntryKind.WORD : EntryKind.TOPIC;
	}

	Long getEntryId() {
		return wordId != null ? wordId : topicId;
	}

	Long getId() {
		return id;
	}

	LessonSource getSource() {
		return source;
	}

	Teaching getTeaching() {
		return teaching;
	}

	List<Example> getExamples() {
		return examples;
	}

	UUID getAttemptId() {
		return attemptId;
	}

	boolean isExercisesReady() {
		return exercisesReady;
	}

	Long getVersion() {
		return version;
	}

}
