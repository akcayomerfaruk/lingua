package com.lingua.practice;

import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import com.lingua.ai.AiAssistant;
import com.lingua.ai.AiPreferences;
import com.lingua.entry.NotebookEntries.PracticeTopic;
import com.lingua.entry.NotebookEntries.PracticeWord;
import com.lingua.entry.StudiedEntries;
import com.lingua.notebook.NotebookAccess;
import com.lingua.notebook.NotebookInfo;
import com.lingua.practice.PracticeSessions.Row;
import com.lingua.practice.PracticeState.Material;
import com.lingua.practice.PracticeState.Message;
import com.lingua.reading.ReadingResponses;
import com.lingua.reading.SelectionExplainer;
import com.lingua.study.PracticeRecords;
import com.lingua.suggestion.Languages;

import org.springframework.stereotype.Service;

/**
 * Carries out the steps of the practice areas. A step reads the session, asks the AI without
 * holding a database connection, and stores the result only if the session has not changed.
 */
@Service
class PracticeService {

	private static final int MAX_MESSAGES = 400;

	private static final int MAX_CHARACTERS = 90000;

	/** The explainer takes texts up to this length; longer messages are cut around the selection. */
	private static final int EXPLAINED_LENGTH = 15000;

	private static final int EXPLAINED_BEFORE = 6000;

	private final NotebookAccess notebooks;

	private final StudiedEntries entries;

	private final PracticeSessions sessions;

	private final WritingCoach coach;

	private final ChatPartner partner;

	private final SoundCoach soundCoach;

	private final SelectionExplainer explainer;

	private final AiPreferences models;

	private final AiAssistant ai;

	private final Clock clock;

	PracticeService(NotebookAccess notebooks, StudiedEntries entries, PracticeSessions sessions, WritingCoach coach,
			ChatPartner partner, SoundCoach soundCoach, SelectionExplainer explainer, AiPreferences models,
			AiAssistant ai, Clock clock) {
		this.notebooks = notebooks;
		this.entries = entries;
		this.sessions = sessions;
		this.coach = coach;
		this.partner = partner;
		this.soundCoach = soundCoach;
		this.explainer = explainer;
		this.models = models;
		this.ai = ai;
		this.clock = clock;
	}

	PracticeResponses.Session create(Long userId, Long notebookId, PracticeRequests.Create request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		StudiedEntries.Picked picked = entries.pick(notebook, new StudiedEntries.Choice(request.source(),
				request.wordSelection(), request.topicSelection(), request.wordIds(), request.topicIds()));
		var mode = PracticeRecords.Mode.valueOf(request.mode().toUpperCase(Locale.ROOT));
		boolean writing = mode == PracticeRecords.Mode.WRITING;
		var state = new PracticeState();
		state.inputMaterial = request.material() == null ? "" : request.material();
		boolean ownText = writing && !state.inputMaterial.isBlank();
		boolean automatic = request.level() == null || request.level().isEmpty() || "auto".equals(request.level());
		// The learner's own text sets its own level.
		state.level = !automatic ? request.level() : ownText ? "" : picked.commonLevel();
		state.topic = request.topic() == null ? "" : request.topic().strip();
		state.writingFormat = writing ? request.writingFormat() : null;
		state.targetLanguage = Languages.name(notebook.targetLanguage());
		state.nativeLanguage = Languages.name(notebook.nativeLanguage());
		state.words = picked.words().stream().map(PracticeWord::term).toList();
		state.wordContext = picked.words()
			.stream()
			.map(word -> new PracticeState.WordContext(word.term(), word.meaning()))
			.toList();
		state.topics = picked.topics().stream().map(PracticeTopic::title).toList();
		state.topicContext = picked.topics()
			.stream()
			.map(topic -> new PracticeState.TopicContext(topic.title(), topic.description()))
			.toList();
		state.draft = ownText ? state.inputMaterial : "";
		if (mode == PracticeRecords.Mode.SHADOWING || mode == PracticeRecords.Mode.PRONUNCIATION) {
			if (request.parentId() != null) {
				return sessions.view(sessions.createFrom(userId, notebookId, mode, state, request.parentId()));
			}
			state.soundFocus = request.soundFocus() == null ? "rhythm" : request.soundFocus();
			state.soundTarget = request.soundTarget() == null ? "" : request.soundTarget().strip();
			state.material = ownMaterial(state.inputMaterial.strip());
		}
		return sessions.view(sessions.create(userId, notebookId, mode, state));
	}

	/** The learner's own text to read aloud is named by its beginning. */
	private static Material ownMaterial(String text) {
		if (text.isEmpty()) {
			return null;
		}
		int length = text.codePointCount(0, text.length());
		if (length > SoundRules.LONGEST_TEXT) {
			throw PracticeErrors.invalidSelection();
		}
		return new Material(text.substring(0, text.offsetByCodePoints(0, Math.min(length, 80))).strip(), text, null);
	}

	PracticeResponses.Session act(Long userId, Long notebookId, long sessionId, PracticeRequests.Action request) {
		if (request.action().endsWith("finish")) {
			if (sessionId > 0) {
				notebooks.require(userId, notebookId);
				throw PracticeErrors.completed();
			}
			return sessions.finish(userId, notebookId, sessionId, request.revision(), request.text(),
					request.speakingDurationMs(), "archive_finish".equals(request.action()));
		}
		Row row = sessions.open(userId, notebookId, sessionId);
		if (row.carriedOut(request.requestId())) {
			return sessions.view(row);
		}
		if (row.revision() != request.revision()) {
			throw PracticeErrors.stale();
		}
		// A conversation in the history can still be analysed.
		if (!row.active() && !(row.conversation() && "evaluate".equals(request.action()))) {
			throw PracticeErrors.completed();
		}
		if ("draft".equals(request.action())) {
			row.state().draft = request.text() == null ? "" : request.text();
		}
		else if (row.speaking()) {
			speak(userId, row.state(), request);
		}
		else if (row.conversation()) {
			chat(userId, row.state(), request);
		}
		else if (row.sound()) {
			prepare(userId, row.state(), request);
		}
		else {
			write(userId, row.state(), request);
		}
		return sessions.view(sessions.save(userId, notebookId, row, request.requestId()));
	}

	private void prepare(Long userId, PracticeState state, PracticeRequests.Action request) {
		if (!"generate".equals(request.action())) {
			throw PracticeErrors.invalidAction();
		}
		if (state.material != null) {
			throw PracticeErrors.alreadyGenerated();
		}
		state.activeModel = models.modelFor(userId, null);
		state.material = soundCoach.material(userId, state.activeModel, state);
	}

	private void write(Long userId, PracticeState state, PracticeRequests.Action request) {
		String model = models.modelFor(userId, null);
		switch (request.action()) {
			case "generate" -> {
				if (state.assignment != null) {
					throw PracticeErrors.alreadyGenerated();
				}
				state.assignment = coach.task(userId, model, state);
			}
			case "evaluate" -> {
				String text = request.text() == null ? state.draft : request.text();
				if (text.isBlank()) {
					throw PracticeErrors.emptyText();
				}
				state.addVersion(text, coach.assess(userId, model, state, text));
				state.evaluationCount = (state.evaluationCount == null ? 0 : state.evaluationCount) + 1;
			}
			case "hint" -> state.hint = coach.hint(userId, model, state);
			default -> throw PracticeErrors.invalidAction();
		}
		state.activeModel = model;
	}

	private void chat(Long userId, PracticeState state, PracticeRequests.Action request) {
		String model = models.modelFor(userId, null);
		switch (request.action()) {
			case "message" -> {
				String text = request.text() == null ? "" : request.text();
				if (text.isBlank()) {
					throw PracticeErrors.emptyText();
				}
				if (state.messages.size() >= MAX_MESSAGES
						|| characters(state.messages) + text.length() > MAX_CHARACTERS) {
					throw PracticeErrors.chatLimit();
				}
				ChatPartner.Answer answer = partner.answer(userId, model, state, text);
				String now = clock.instant().toString();
				List<Message> messages = new ArrayList<>(state.messages);
				messages.add(new Message(UUID.randomUUID().toString(), Message.USER, text, now, answer.notes(),
						request.requestId(), null, null));
				messages.add(new Message(UUID.randomUUID().toString(), Message.ASSISTANT, answer.reply(), now, null,
						null, model, null));
				state.messages = messages;
				state.draft = "";
			}
			case "evaluate" -> analyse(userId, model, state, false);
			case "hint" -> state.hint = partner.hint(userId, model, state);
			default -> throw PracticeErrors.invalidAction();
		}
		state.activeModel = model;
	}

	private void speak(Long userId, PracticeState state, PracticeRequests.Action request) {
		switch (request.action()) {
			case "transcript" -> {
				state.messages = SpokenMessages.record(state.messages, request, clock.instant());
				if (request.model() != null) {
					state.liveModel = request.model();
				}
			}
			case "revise_transcript" ->
				state.messages = SpokenMessages.correct(state.messages, request.messageId(), request.text());
			case "evaluate" -> {
				String model = models.modelFor(userId, null);
				analyse(userId, model, state, true);
				state.activeModel = model;
			}
			default -> throw PracticeErrors.invalidAction();
		}
	}

	private void analyse(Long userId, String model, PracticeState state, boolean spoken) {
		if (state.messages.stream().noneMatch(Message::assessable)) {
			throw PracticeErrors.emptyText();
		}
		state.addVersion("", partner.analyse(userId, model, state, spoken));
	}

	/** The sound goes from the browser to the provider; the server only opens the door. */
	PracticeResponses.LiveToken live(Long userId, Long notebookId, long sessionId) {
		Row row = sessions.open(userId, notebookId, sessionId);
		if (!row.speaking()) {
			throw PracticeErrors.invalidAction();
		}
		if (!row.active()) {
			throw PracticeErrors.completed();
		}
		List<Message> messages = row.state().messages;
		if (messages.size() >= MAX_MESSAGES || characters(messages) >= MAX_CHARACTERS) {
			throw PracticeErrors.chatLimit();
		}
		String instruction = partner.liveInstruction(row.state());
		return PracticeResponses.LiveToken.of(ai.openLive(userId, instruction), !messages.isEmpty(), instruction);
	}

	private static int characters(List<Message> messages) {
		return messages.stream().mapToInt(message -> message.text().length()).sum();
	}

	ReadingResponses.CandidateView explain(Long userId, Long notebookId, long sessionId,
			PracticeRequests.Selection request) {
		Row row = sessions.open(userId, notebookId, sessionId);
		if (row.sound()) {
			if (!SoundRules.sound(row.state()).id().equals(request.messageId())) {
				throw PracticeErrors.invalidSelection();
			}
			return explainer.explainInConversation(userId, notebookId, SoundRules.passage(row.state()),
					request.selection(), request.start(), request.end(), List.of());
		}
		if (!row.conversation()) {
			throw PracticeErrors.invalidAction();
		}
		List<Message> messages = row.state().messages;
		int index = 0;
		while (index < messages.size() && !messages.get(index).id().equals(request.messageId())) {
			index++;
		}
		if (index == messages.size()) {
			throw PracticeErrors.invalidSelection();
		}
		String text = messages.get(index).text();
		int length = text.codePointCount(0, text.length());
		if (request.end() > length) {
			throw PracticeErrors.invalidSelection();
		}
		int from = Math.max(0, request.start() - EXPLAINED_BEFORE);
		int to = Math.min(length, from + EXPLAINED_LENGTH);
		String passage = text.substring(text.offsetByCodePoints(0, from), text.offsetByCodePoints(0, to));
		List<SelectionExplainer.Turn> around = messages.subList(Math.max(0, index - 2),
				Math.min(messages.size(), index + 2))
			.stream()
			.map(message -> new SelectionExplainer.Turn(message.role(), message.text()))
			.toList();
		return explainer.explainInConversation(userId, notebookId, passage, request.selection(),
				request.start() - from, request.end() - from, around);
	}

}
