package com.vocafolio.lesson;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.vocafolio.entry.EntryContent;
import com.vocafolio.entry.EntryKind;

/**
 * What the lesson screen may know. Sentences of open questions stay on the server. The teaching and
 * the examples are only sent while reading, because they would help with the exercises.
 */
record LessonResponse(Long id, EntryKind kind, Long entryId, Long version, UUID attemptId, boolean exercisesReady,
		String term, String meaning, String partOfSpeech, String level, String phonetic, String phoneticNative,
		String pronunciationNote, LocalDate nextReviewDate, Stage stage, boolean completed, Progress progress,
		Teaching teaching, List<Example> examples, ExerciseView exercise) {

	record Progress(int arranged, int written, int mistakes, int hintsUsed, int answersRevealed, int recallCorrect,
			int recallAttempts) {
	}

	/**
	 * @param id changes with every new question
	 * @param hintsUsed and {@code hintsLeft} are counted for this question alone
	 * @param placed the words that stood after the last hint when arranging
	 * @param hint when writing, the steps asked for so far
	 * @param revealed null until the user gives up
	 */
	record ExerciseView(UUID id, String translation, List<String> tokens, int hintsUsed, int hintsLeft,
			List<Integer> placed, Hint hint, String revealed, Question.Retry retry, Question.Uncounted uncounted,
			Question.Result result) {
	}

	static LessonResponse of(Lesson lesson, EntryContent.Content entry) {
		Attempt attempt = lesson.getAttempt();
		boolean reading = attempt.stage() == Stage.LEARN;
		return new LessonResponse(lesson.getId(), lesson.getKind(), lesson.getEntryId(), lesson.getVersion(),
				lesson.getAttemptId(), lesson.isExercisesReady(), entry.term(), entry.meaning(), entry.partOfSpeech(),
				entry.level(), entry.phonetic(), entry.phoneticNative(), entry.pronunciationNote(),
				entry.nextReviewDate(), attempt.stage(), attempt.finished(),
				new Progress(attempt.arranged(), attempt.written(), attempt.mistakes(), attempt.hints(),
						attempt.reveals(), attempt.recallCorrect(), attempt.recallAttempts()),
				reading ? lesson.getTeaching() : null, reading ? lesson.getExamples() : null, exercise(lesson));
	}

	private static ExerciseView exercise(Lesson lesson) {
		Question question = lesson.getAttempt().question();
		if (question == null) {
			return null;
		}
		Exercise exercise = lesson.currentExercise();
		Help help = question.help() == null ? new Help(0, null, null) : question.help();
		Hint hint = help.hint() != null && help.used() < Hint.STEPS ? help.hint().firstStep() : help.hint();
		return new ExerciseView(question.id(), exercise.translation(), question.tokens(), help.used(),
				question.helpLeft(), help.placed(), hint, question.revealed() ? exercise.sentence() : null,
				question.retry(), question.uncounted(), question.result());
	}

}
