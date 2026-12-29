package com.vocafolio.listening;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiAssistant.Speech;
import com.vocafolio.ai.AiPreferences;
import com.vocafolio.common.OneAtATime;
import com.vocafolio.common.WordCount;
import com.vocafolio.common.error.ApiException;
import com.vocafolio.entry.NotebookEntries.PracticeTopic;
import com.vocafolio.entry.NotebookEntries.PracticeWord;
import com.vocafolio.entry.StudiedEntries;
import com.vocafolio.listening.ListeningState.DurationCheck;
import com.vocafolio.listening.ListeningState.Material;
import com.vocafolio.listening.Listenings.Row;
import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.notebook.NotebookInfo;
import com.vocafolio.suggestion.Languages;

import org.springframework.stereotype.Service;

/**
 * Prepares a listening in steps the browser asks for one by one: text, audio and, for longer ones,
 * questions. Every finished step is stored, so a failed one can be repeated alone. No database
 * connection is held while the AI answers.
 */
@Service
class ListeningService {

	/** From this length on, the questions wait until the audio has the right length. */
	private static final int LONG_SECONDS = 120;

	private static final int SPOKEN_WORDS_PER_MINUTE = 110;

	private final NotebookAccess notebooks;

	private final StudiedEntries entries;

	private final Listenings listenings;

	private final ListeningWriter writer;

	private final AiAssistant ai;

	private final AiPreferences models;

	private final OneAtATime oneAtATime = new OneAtATime();

	ListeningService(NotebookAccess notebooks, StudiedEntries entries, Listenings listenings, ListeningWriter writer,
			AiAssistant ai, AiPreferences models) {
		this.notebooks = notebooks;
		this.entries = entries;
		this.listenings = listenings;
		this.writer = writer;
		this.ai = ai;
		this.models = models;
	}

	Row create(Long userId, Long notebookId, ListeningRequests.Create request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		StudiedEntries.Picked picked = entries.pick(notebook, new StudiedEntries.Choice(request.source(),
				request.wordSelection(), request.topicSelection(), request.wordIds(), request.topicIds()));
		var state = new ListeningState();
		state.inputMaterial = request.material() == null ? "" : request.material().strip();
		boolean own = !state.inputMaterial.isEmpty();
		boolean automatic = request.level() == null || request.level().isEmpty() || "auto".equals(request.level());
		// The learner's own text sets its own level.
		state.level = !automatic ? request.level() : own ? "" : picked.commonLevel();
		state.topic = request.topic() == null ? "" : request.topic().strip();
		state.listeningTitle = request.listeningTitle() == null ? "" : request.listeningTitle().strip();
		ListeningRequests.Options options = request.listeningOptions();
		if (!own && options != null) {
			state.listeningOptions = new ListeningState.Options(options.durationSeconds(), options.theme(),
					options.format());
		}
		state.targetLanguage = Languages.name(notebook.targetLanguage());
		state.nativeLanguage = Languages.name(notebook.nativeLanguage());
		state.words = picked.words().stream().map(PracticeWord::term).toList();
		state.wordContext = picked.words()
			.stream()
			.map(word -> new ListeningState.WordContext(word.term(), word.meaning()))
			.toList();
		state.topics = picked.topics().stream().map(PracticeTopic::title).toList();
		state.topicContext = picked.topics()
			.stream()
			.map(topic -> new ListeningState.TopicContext(topic.title(), topic.description()))
			.toList();
		return listenings.create(userId, notebookId, state);
	}

	Row act(Long userId, Long notebookId, long id, ListeningRequests.Action request) {
		return switch (request.action()) {
			case "generate" -> write(userId, notebookId, id, request.revision());
			case "listening_questions" -> ask(userId, notebookId, id, request.revision());
			case "listening_answer" -> {
				if (request.questionIndex() == null || request.optionIndex() == null) {
					throw ListeningErrors.invalidAnswers();
				}
				yield listenings.answer(userId, notebookId, id, request.revision(), request.questionIndex(),
						request.optionIndex());
			}
			default -> remember(userId, notebookId, id, request);
		};
	}

	private Row write(Long userId, Long notebookId, long id, int revision) {
		Row row = listenings.open(userId, notebookId, id);
		ListeningState state = row.state();
		if (state.material != null) {
			throw ListeningErrors.alreadyGenerated();
		}
		requireRevision(row, revision);
		String model = models.modelFor(userId, null);
		boolean questionsLater = state.listeningOptions != null
				&& state.listeningOptions.durationSeconds() >= LONG_SECONDS;
		Material written = questionsLater ? writer.passage(userId, model, state) : writer.material(userId, model, state);
		Material material = state.inputMaterial.isEmpty() || state.listeningTitle.isEmpty() ? written
				: new Material(state.listeningTitle, written.passage(), written.questions());
		return listenings.change(userId, notebookId, id, revision, changed -> {
			changed.material = material;
			changed.listeningQuestionsPending = questionsLater ? true : null;
			changed.activeModel = model;
		});
	}

	private Row ask(Long userId, Long notebookId, long id, int revision) {
		Row row = listenings.open(userId, notebookId, id);
		ListeningState state = row.state();
		if (state.material == null || !row.hasAudio()) {
			throw ListeningErrors.invalidAction();
		}
		if (!state.questionsPending()) {
			return row;
		}
		requireRevision(row, revision);
		String model = models.modelFor(userId, null);
		Material complete = writer.withQuestions(userId, model, state);
		return listenings.change(userId, notebookId, id, revision, changed -> {
			changed.material = complete;
			changed.listeningQuestionsPending = null;
			changed.activeModel = model;
		});
	}

	private Row remember(Long userId, Long notebookId, long id, ListeningRequests.Action request) {
		Row row = listenings.open(userId, notebookId, id);
		if (row.finished() && request.selections() != null) {
			throw ListeningErrors.completed();
		}
		return listenings.change(userId, notebookId, id, request.revision(), state -> {
			if (request.selections() != null) {
				state.selections = selections(state, request.selections());
			}
			if (request.position() != null) {
				state.audioPosition = request.position();
			}
			if (request.speed() != null) {
				state.audioSpeed = request.speed();
			}
		});
	}

	/** A checked question keeps its answer, whatever the browser still has. */
	private static List<Integer> selections(ListeningState state, List<Integer> chosen) {
		List<ListeningState.Question> questions = state.material == null ? List.of() : state.material.questions();
		if (state.results != null || chosen.size() != questions.size()) {
			throw ListeningErrors.invalidAnswers();
		}
		List<Integer> result = new ArrayList<>();
		for (int i = 0; i < chosen.size(); i++) {
			Integer option = chosen.get(i);
			if (option != null && (option < 0 || option >= questions.get(i).options().size())) {
				throw ListeningErrors.invalidAnswers();
			}
			ListeningState.Check check = state.check(i);
			result.add(check == null ? option : Integer.valueOf(check.selected()));
		}
		return result;
	}

	byte[] audio(Long userId, Long notebookId, long id) {
		return listenings.audio(userId, notebookId, id).orElseThrow(ListeningErrors::notFound);
	}

	/** Reads the text aloud, once; later calls return the stored audio. */
	byte[] createAudio(Long userId, Long notebookId, long id) {
		return oneAtATime.run(id, () -> {
			Row row = listenings.open(userId, notebookId, id);
			if (!row.hasAudio()) {
				if (row.state().material == null) {
					throw ListeningErrors.invalidAction();
				}
				read(userId, notebookId, row);
			}
			return audio(userId, notebookId, id);
		});
	}

	private void read(Long userId, Long notebookId, Row row) {
		ListeningState state = row.state();
		Material material = state.material;
		String narration = ListeningRules.narration(material);
		int expected = state.listeningOptions != null ? state.listeningOptions.durationSeconds()
				: WordCount.of(narration) * 60 / SPOKEN_WORDS_PER_MINUTE;
		Duration timeout = Duration.ofSeconds(Math.clamp(expected, 40, 180));
		Speech speech = ai.speak(userId, narration, timeout);
		DurationCheck check = null;
		if (state.questionsPending()) {
			int target = state.listeningOptions.durationSeconds();
			double tolerance = Math.max(30, target * 0.2);
			if (off(speech, target) > tolerance) {
				try {
					Material revised = writer.passage(userId, models.modelFor(userId, null), state, material,
							speech.audio().seconds());
					Speech again = ai.speak(userId, ListeningRules.narration(revised), timeout);
					if (off(again, target) < off(speech, target)) {
						material = revised;
						speech = again;
					}
				}
				catch (ApiException ex) {
					// The first audio can be used; the learner decides whether its length is all right.
				}
			}
			if (off(speech, target) > tolerance) {
				check = new DurationCheck(target, (int) Math.round(speech.audio().seconds()));
			}
		}
		Material spoken = material;
		DurationCheck difference = check;
		String model = speech.model();
		listenings.addAudio(userId, notebookId, row.id(), row.revision(), speech.audio(), changed -> {
			changed.material = spoken;
			changed.listeningDurationCheck = difference;
			changed.audioModel = model;
		});
	}

	private static double off(Speech speech, int target) {
		return Math.abs(speech.audio().seconds() - target);
	}

	private static void requireRevision(Row row, int revision) {
		if (row.revision() != revision) {
			throw ListeningErrors.stale();
		}
	}

}
