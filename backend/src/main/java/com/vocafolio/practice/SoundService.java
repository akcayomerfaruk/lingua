package com.vocafolio.practice;

import java.time.Duration;
import java.util.List;
import java.util.Optional;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiPreferences;
import com.vocafolio.common.OneAtATime;
import com.vocafolio.common.WordCount;
import com.vocafolio.practice.PracticeSessions.Row;
import com.vocafolio.practice.PracticeTakes.Recording;
import com.vocafolio.practice.PracticeTakes.Take;
import com.vocafolio.practice.SoundRules.Sound;
import com.vocafolio.study.PracticeRecords.Mode;

import org.springframework.stereotype.Service;

/**
 * Reference audio and recordings of shadowing and pronunciation. No database connection is held
 * while the AI speaks or listens.
 */
@Service
class SoundService {

	/** Slower than usual speech, so that the wait is long enough. */
	private static final int WORDS_PER_MINUTE = 110;

	private final PracticeSessions sessions;

	private final PracticeAudio audio;

	private final PracticeTakes takes;

	private final SoundCoach coach;

	private final AiAssistant ai;

	private final AiPreferences models;

	private final OneAtATime oneAtATime = new OneAtATime();

	SoundService(PracticeSessions sessions, PracticeAudio audio, PracticeTakes takes, SoundCoach coach, AiAssistant ai,
			AiPreferences models) {
		this.sessions = sessions;
		this.audio = audio;
		this.takes = takes;
		this.coach = coach;
		this.ai = ai;
		this.models = models;
	}

	byte[] audio(Long userId, Long notebookId, long sessionId, String segment) {
		Row row = sound(userId, notebookId, sessionId);
		SoundRules.reference(row.state(), segment);
		return audio.find(row.id(), segment).orElseThrow(PracticeErrors::notFound);
	}

	/** Reads a segment aloud, once; later calls return the stored audio. */
	byte[] createAudio(Long userId, Long notebookId, long sessionId, String segment) {
		return oneAtATime.run(List.of(sessionId, segment), () -> {
			Row row = sound(userId, notebookId, sessionId);
			String text = SoundRules.reference(row.state(), segment);
			Optional<byte[]> stored = audio.find(row.id(), segment);
			if (stored.isPresent()) {
				return stored.get();
			}
			requireActive(row);
			int seconds = Math.clamp(WordCount.of(text) * 60L / WORDS_PER_MINUTE, 40, 180);
			byte[] file = ai.speak(userId, text, Duration.ofSeconds(seconds)).audio().file();
			audio.add(row.id(), segment, file);
			return file;
		});
	}

	List<PracticeResponses.TakeView> takes(Long userId, Long notebookId, long sessionId) {
		return views(pronunciation(userId, notebookId, sessionId));
	}

	/** @param referenceId the text the browser recorded, null if it does not say */
	List<PracticeResponses.TakeView> record(Long userId, Long notebookId, long sessionId, String clientId,
			String segment, String referenceId, byte[] file) {
		Row row = pronunciation(userId, notebookId, sessionId);
		requireActive(row);
		SoundRules.reference(row.state(), segment);
		Sound sound = SoundRules.sound(row.state());
		if (referenceId != null && !referenceId.equals(sound.id())) {
			throw PracticeErrors.stale();
		}
		if (!audio.segments(row.id()).contains(segment)) {
			throw PracticeErrors.referenceNotReady();
		}
		takes.add(row.id(), clientId, segment, sound.id(), file);
		return views(row);
	}

	/** Lets the AI listen to a recording. The same model does not listen to it twice. */
	List<PracticeResponses.TakeView> evaluate(Long userId, Long notebookId, long sessionId, long takeId) {
		return oneAtATime.run(takeId, () -> {
			Row row = pronunciation(userId, notebookId, sessionId);
			requireActive(row);
			Take take = takes.find(row.id(), takeId).orElseThrow(PracticeErrors::notFound);
			if (take.silent()) {
				throw PracticeErrors.silent();
			}
			String model = models.modelFor(userId, null);
			if (take.analysis() == null || !take.analysis().madeBy(model)) {
				String reference = SoundRules.reference(row.state(), take.segment());
				byte[] file = takes.recording(row.id(), takeId).orElseThrow(PracticeErrors::notFound).audio();
				takes.review(row.id(), takeId, coach.assess(userId, model, row.state(), reference, file));
			}
			return views(row);
		});
	}

	Recording recording(Long userId, Long notebookId, long sessionId, long takeId) {
		Row row = pronunciation(userId, notebookId, sessionId);
		return takes.recording(row.id(), takeId).orElseThrow(PracticeErrors::notFound);
	}

	void remove(Long userId, Long notebookId, long sessionId, long takeId) {
		Row row = pronunciation(userId, notebookId, sessionId);
		requireActive(row);
		takes.remove(row.id(), takeId);
	}

	private List<PracticeResponses.TakeView> views(Row row) {
		return takes.list(row.id()).stream().map(PracticeResponses.TakeView::of).toList();
	}

	private Row sound(Long userId, Long notebookId, long sessionId) {
		Row row = sessions.open(userId, notebookId, sessionId);
		if (!row.sound()) {
			throw PracticeErrors.invalidAction();
		}
		return row;
	}

	private Row pronunciation(Long userId, Long notebookId, long sessionId) {
		Row row = sessions.open(userId, notebookId, sessionId);
		if (row.mode() != Mode.PRONUNCIATION) {
			throw PracticeErrors.invalidAction();
		}
		return row;
	}

	private static void requireActive(Row row) {
		if (!row.active()) {
			throw PracticeErrors.completed();
		}
	}

}
