package com.vocafolio.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.common.error.ApiException;
import com.vocafolio.entry.EntryKind;
import com.vocafolio.entry.NotebookEntries;
import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.notebook.NotebookInfo;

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

	private final NotebookEntries entries;

	private final AiAssistant ai;

	LessonPlay(NotebookAccess notebooks, LessonStore store, LessonWriter writer, Tutor tutor,
			NotebookEntries entries, AiAssistant ai) {
		this.notebooks = notebooks;
		this.store = store;
		this.writer = writer;
		this.tutor = tutor;
		this.entries = entries;
		this.ai = ai;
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
		LessonStep step;
		try {
			step = step(userId, notebook, lesson, request);
		}
		catch (ApiException ex) {
			if (ex.getCode().equals(AiAssistant.DAILY_LIMIT)) {
				store.pause(lesson, new Pause(request.answer(), request.tokenOrder()));
			}
			throw ex;
		}
		return store.save(userId, notebook, lesson, request, step, lesson.isPaused() && !ai.hasCallsLeft(userId));
	}

	private LessonStep step(Long userId, NotebookInfo notebook, Lesson lesson, LessonActionRequest request) {
		return switch (request.action()) {
			case NEXT -> next(userId, request.model(), notebook, lesson);
			case ANSWER -> answer(userId, notebook, lesson, request);
			case HINT -> hint(lesson, request);
			case REVEAL -> LessonStep.to(openQuestion(lesson).reveal(), lesson.getExercises());
			case RESTART -> restart(lesson);
		};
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
				lesson.getSource(), arranging ? LessonPart.ONE_ARRANGE : LessonPart.ONE_WRITE, known,
				WordRange.of(lesson.getSource().level()).around(lesson.currentExercise().sentence())));
		Exercises written = draft.exercises();
		Exercise replacement = (arranging ? written.arrange() : written.write()).getFirst();
		Exercises changed = exercises.replace(attempt.stage(), attempt.index(), replacement);
		return LessonStep.to(attempt.next(changed), changed);
	}

	private LessonStep answer(Long userId, NotebookInfo notebook, Lesson lesson, LessonActionRequest request) {
		Attempt attempt = openQuestion(lesson);
		Exercise exercise = lesson.currentExercise();
		String answer = attempt.stage() == Stage.ARRANGE ? arranged(attempt.question().tokens(), request.tokenOrder())
				: written(request.answer());
		Judgement judgement = judge(userId, notebook, lesson, request, exercise, answer);
		Attempt answered = attempt.answer(answer, judgement, exercise, beginning(attempt, exercise, request));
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
		String judged = lesson.getAttempt().stage() == Stage.WRITE ? Sentences.framedLike(exercise.sentence(), answer,
				Locale.forLanguageTag(notebook.targetLanguage())) : answer;
		Judgement judgement = tutor.judge(userId, request.model(), notebook, lesson, exercise, judged);
		String expected = judgement.expected(exercise);
		return judgement.withSuggestions(judgement.suggestions()
			.stream()
			.map(suggestion -> suggestion.quotingTheWord(expected))
			.filter(suggestion -> isNew(notebook, lesson, suggestion, expected))
			.toList());
	}

	/** Neither studied right now nor in the notebook, and shown by the right sentence. */
	private boolean isNew(NotebookInfo notebook, Lesson lesson, Judgement.Suggestion suggestion, String sentence) {
		if (suggestion.kind() == null || suggestion.name() == null || suggestion.name().isBlank()
				|| suggestion.quote() == null || !Sentences.quotes(sentence, suggestion.quote())
				|| Sentences.key(suggestion.name()).equals(Sentences.key(lesson.getSource().term()))) {
			return false;
		}
		if (suggestion.kind() == EntryKind.TOPIC) {
			return entries.topicsNamed(notebook, suggestion.name()).isEmpty();
		}
		return !Sentences.key(suggestion.quote()).equals(Sentences.key(sentence))
				&& entries.wordsNamed(notebook, suggestion.name()).isEmpty();
	}

	private static String arranged(List<String> tokens, List<Integer> order) {
		if (order == null || !order.stream().sorted().toList().equals(IntStream.range(0, tokens.size()).boxed().toList())) {
			throw LessonErrors.invalidAnswer("token_order: use every word exactly once");
		}
		return order.stream().map(tokens::get).collect(Collectors.joining(" "));
	}

	/** The words that stand right at the beginning; none if only the judge sees what is wrong. */
	private static List<Integer> beginning(Attempt attempt, Exercise exercise, LessonActionRequest request) {
		if (attempt.stage() != Stage.ARRANGE) {
			return List.of();
		}
		Arrangement arrangement = Arrangement.of(exercise, attempt.question().tokens(), request.tokenOrder());
		return arrangement.next() == null ? List.of() : arrangement.right();
	}

	private static String written(String answer) {
		if (answer == null || answer.isBlank()) {
			throw LessonErrors.invalidAnswer("answer: must not be empty");
		}
		return answer.strip();
	}

	/** Places the next word when arranging. When writing, shows the parts of the sentence and then opens them. */
	private LessonStep hint(Lesson lesson, LessonActionRequest request) {
		Attempt attempt = openQuestion(lesson);
		Question question = attempt.question();
		if (lesson.helpLeft() == 0) {
			throw LessonErrors.invalidAction();
		}
		if (attempt.stage() == Stage.WRITE) {
			Help help = question.help().hint() != null ? question.help().opening(part(question.help(), request.part()))
					: question.help().showing(Hint.of(lesson.currentExercise().parts()));
			return LessonStep.to(attempt.withHelp(help), lesson.getExercises());
		}
		Arrangement arrangement = Arrangement.of(lesson.currentExercise(), question.tokens(),
				begun(question.tokens(), request.tokenOrder()));
		// A sentence that is already right needs no help and costs none.
		return LessonStep.to(
				arrangement.next() == null ? attempt
						: attempt.withHelp(question.help().placing(arrangement.withNext())),
				lesson.getExercises());
	}

	private static int part(Help help, Integer wanted) {
		if (wanted == null) {
			return help.closed().getFirst();
		}
		if (!help.closed().contains(wanted)) {
			throw LessonErrors.invalidAnswer("part: must be one that is still closed");
		}
		return wanted;
	}

	private static List<Integer> begun(List<String> tokens, List<Integer> order) {
		List<Integer> begun = order == null ? List.of() : order;
		if (begun.stream().distinct().count() != begun.size()
				|| begun.stream().anyMatch(position -> position < 0 || position >= tokens.size())) {
			throw LessonErrors.invalidAnswer("token_order: use every word at most once");
		}
		return begun;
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
