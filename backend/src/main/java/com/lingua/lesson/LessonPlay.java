package com.lingua.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import com.lingua.notebook.NotebookAccess;
import com.lingua.notebook.NotebookInfo;

import org.springframework.stereotype.Service;

/**
 * Carries out what the user does in a lesson. Like opening a lesson, it asks the AI between two
 * short transactions. If the lesson changed meanwhile, the result is dropped and nothing counts.
 */
@Service
class LessonPlay {

	private final NotebookAccess notebooks;

	private final LessonStore store;

	private final LessonWriter writer;

	private final Tutor tutor;

	LessonPlay(NotebookAccess notebooks, LessonStore store, LessonWriter writer, Tutor tutor) {
		this.notebooks = notebooks;
		this.store = store;
		this.writer = writer;
		this.tutor = tutor;
	}

	LessonResponse act(Long userId, Long notebookId, Long lessonId, LessonActionRequest request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		LessonResponse view = store.view(notebook, lessonId);
		if (store.isRepeated(lessonId, request.requestId())) {
			return view;
		}
		Lesson lesson = store.find(notebook, lessonId);
		if (!lesson.getVersion().equals(request.version())) {
			throw LessonErrors.staleSession();
		}
		LessonStep step = switch (request.action()) {
			case NEXT -> next(userId, request.model(), notebook, lesson);
			case ANSWER -> answer(userId, notebook, lesson, request);
			case HINT -> hint(userId, request.model(), notebook, lesson);
			case REVEAL -> LessonStep.to(openQuestion(lesson).reveal(), lesson.getExercises());
			case RESTART -> restart(lesson);
		};
		return store.save(userId, notebook, lesson, request, step);
	}

	private LessonStep next(Long userId, String model, NotebookInfo notebook, Lesson lesson) {
		Attempt attempt = lesson.getAttempt();
		Exercises exercises = lesson.getExercises();
		if (attempt.stage() == Stage.DONE || (attempt.stage() == Stage.LEARN && !lesson.isExercisesReady())) {
			throw LessonErrors.invalidAction();
		}
		if (attempt.stage() == Stage.LEARN || (attempt.question().result() != null
				&& attempt.question().result().accepted())) {
			return LessonStep.to(attempt.next(exercises), exercises);
		}
		if (!attempt.question().needsReplacement()) {
			throw LessonErrors.invalidAction();
		}
		List<String> known = new ArrayList<>(lesson.knownSentences());
		known.addAll(exercises.sentences());
		boolean arranging = attempt.stage() == Stage.ARRANGE;
		LessonDraft draft = writer.write(userId, model, new LessonWriter.Task(notebook, lesson.getKind(),
				lesson.getSource(), arranging ? LessonPart.ONE_ARRANGE : LessonPart.ONE_WRITE, known));
		Exercise replacement = (arranging ? draft.arrange() : draft.write()).getFirst();
		Exercises changed = exercises.replace(attempt.stage(), attempt.index(), replacement);
		return LessonStep.to(attempt.next(changed), changed);
	}

	private LessonStep answer(Long userId, NotebookInfo notebook, Lesson lesson, LessonActionRequest request) {
		Attempt attempt = openQuestion(lesson);
		Exercise exercise = lesson.currentExercise();
		String answer = attempt.stage() == Stage.ARRANGE ? arranged(attempt.question().tokens(), request.tokenOrder())
				: written(request.answer());
		Judgement judgement = judge(userId, notebook, lesson, request, exercise, answer);
		Attempt answered = attempt.answer(answer, judgement, exercise);
		Question.Result result = answered.question().result();
		return new LessonStep(answered, lesson.getExercises(), exercise, answer,
				result == null ? judgement : result.judgement());
	}

	/** Two answers need no judge: the sentence itself, and the native sentence handed back as it is. */
	private Judgement judge(Long userId, NotebookInfo notebook, Lesson lesson, LessonActionRequest request,
			Exercise exercise, String answer) {
		String key = Sentences.key(answer);
		if (key.equals(Sentences.key(exercise.sentence()))) {
			return Judgement.exactAnswer();
		}
		if (key.equals(Sentences.key(exercise.translation()))) {
			return Judgement.otherLanguage();
		}
		return tutor.judge(userId, request.model(), notebook, lesson, exercise, answer);
	}

	private static String arranged(List<String> tokens, List<Integer> order) {
		if (order == null || !order.stream().sorted().toList().equals(IntStream.range(0, tokens.size()).boxed().toList())) {
			throw LessonErrors.invalidAnswer("token_order: use every word exactly once");
		}
		return order.stream().map(tokens::get).collect(Collectors.joining(" "));
	}

	private static String written(String answer) {
		if (answer == null || answer.isBlank()) {
			throw LessonErrors.invalidAnswer("answer: must not be empty");
		}
		return answer.strip();
	}

	/** A second request for the same hint shows the first one and counts once. */
	private LessonStep hint(Long userId, String model, NotebookInfo notebook, Lesson lesson) {
		Attempt attempt = openQuestion(lesson);
		return LessonStep.to(attempt.question().hint() != null ? attempt
				: attempt.withHint(tutor.hint(userId, model, notebook, lesson, lesson.currentExercise())),
				lesson.getExercises());
	}

	private static LessonStep restart(Lesson lesson) {
		// After the tenth answer only the summary is left; it must not be skipped by accident.
		if (lesson.getAttempt().finished() && lesson.getAttempt().stage() != Stage.DONE) {
			throw LessonErrors.invalidAction();
		}
		return LessonStep.to(lesson.getAttempt().restart(), lesson.getExercises());
	}

	private static Attempt openQuestion(Lesson lesson) {
		Attempt attempt = lesson.getAttempt();
		if (attempt.question() == null || !attempt.question().open()) {
			throw LessonErrors.invalidAction();
		}
		return attempt;
	}

}
