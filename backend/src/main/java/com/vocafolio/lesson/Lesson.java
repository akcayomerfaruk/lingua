package com.vocafolio.lesson;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.vocafolio.entry.EntryKind;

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

	@JdbcTypeCode(SqlTypes.JSON)
	private Attempt attempt;

	/** Null unless the attempt waits for the next day. */
	@JdbcTypeCode(SqlTypes.JSON)
	private Pause pause;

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
		replaceMaterial(source, draft, false, now);
	}

	/** The entry was edited. With {@code keepProgress} a half-finished attempt goes on with new questions. */
	final void replaceMaterial(LessonSource source, LessonDraft draft, boolean keepProgress, Instant now) {
		this.source = source;
		this.teaching = draft.teaching();
		this.examples = draft.finishedExamples();
		this.exercises = draft.exercises();
		if (keepProgress && attempt.active()) {
			this.attempt = attempt.next(exercises);
			this.pause = null;
		}
		else {
			beginAttempt(Attempt.fresh());
		}
		this.exercisesReady = true;
		this.updatedAt = now;
	}

	/**
	 * Keeps the teaching, so the lesson opens at once; new exercises follow while it is read. An attempt
	 * that the daily limit stopped goes on instead.
	 */
	void startNewAttempt(Instant now) {
		if (isPaused()) {
			return;
		}
		if (attempt.untouched() && exercises.canBeHelpedWith()) {
			// Nobody has seen these questions used, so writing others would only cost AI calls.
			this.attempt = Attempt.fresh();
		}
		else {
			rememberUsed(exercises.sentences());
			beginAttempt(Attempt.fresh());
			this.exercisesReady = false;
		}
		this.updatedAt = now;
	}

	/**
	 * Saves the outcome of one action. A restart counts as an attempt of its own.
	 * @param stillPaused no AI calls are left, so the attempt must also outlast this action
	 */
	void apply(LessonStep step, boolean restart, boolean stillPaused, Instant now) {
		Pause kept = !stillPaused || step.attempt().finished() ? null
				: attempt.sameOpenQuestion(step.attempt()) ? pause : Pause.EMPTY;
		List<String> replaced = new ArrayList<>(exercises.sentences());
		replaced.removeAll(step.exercises().sentences());
		rememberUsed(replaced);
		this.exercises = step.exercises();
		if (restart) {
			beginAttempt(step.attempt());
		}
		else {
			this.attempt = step.attempt();
		}
		this.pause = kept;
		this.updatedAt = now;
	}

	void discardProgress(Instant now) {
		beginAttempt(Attempt.fresh());
		this.updatedAt = now;
	}

	private void beginAttempt(Attempt attempt) {
		this.attemptId = UUID.randomUUID();
		this.attempt = attempt;
		this.pause = null;
	}

	private void rememberUsed(List<String> sentences) {
		List<String> used = new ArrayList<>(usedSentences);
		used.addAll(sentences);
		this.usedSentences = List.copyOf(used.subList(Math.max(0, used.size() - REMEMBERED_SENTENCES), used.size()));
	}

	Exercise currentExercise() {
		return exercises.get(attempt.stage(), attempt.index());
	}

	/** How often help can still be asked for; writing needs the parts of the sentence for it. */
	int helpLeft() {
		Question question = attempt.question();
		boolean noParts = attempt.stage() == Stage.WRITE && question.help().hint() == null
				&& currentExercise().parts().isEmpty();
		return noParts ? 0 : question.helpLeft();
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

	Exercises getExercises() {
		return exercises;
	}

	Attempt getAttempt() {
		return attempt;
	}

	UUID getAttemptId() {
		return attemptId;
	}

	Pause getPause() {
		return pause;
	}

	boolean isPaused() {
		return pause != null;
	}

	boolean isExercisesReady() {
		return exercisesReady;
	}

	Long getVersion() {
		return version;
	}

}
