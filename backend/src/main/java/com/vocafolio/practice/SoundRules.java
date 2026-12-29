package com.vocafolio.practice;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.vocafolio.ai.Attempts;
import com.vocafolio.practice.PracticeState.Material;
import com.vocafolio.practice.SoundDrafts.Observation;
import com.vocafolio.practice.SoundDrafts.Reviewed;

/** The rules of shadowing and pronunciation that need neither Spring nor the AI. */
final class SoundRules {

	/** Names the whole text where a sentence could be named. */
	static final String WHOLE = "all";

	static final String REVIEWED = "reviewed";

	static final int LONGEST_TEXT = 3000;

	private static final int ID_LENGTH = 24;

	private static final Pattern SENTENCE = Pattern.compile("(?sdU).+?(?:[.!?。！？]+(?=\\s|$)|\\n+|$)");

	private SoundRules() {
	}

	/** {@code start} and {@code end} count code points, which is how the browser cuts the text. */
	record Segment(String id, String text, int start, int end) {
	}

	/** The text split into sentences. Its id changes with the text, so audio never fits another text. */
	record Sound(String id, List<Segment> segments, String focus, String target, String focusNote) {
	}

	static Sound sound(PracticeState state) {
		String passage = passage(state);
		String id = hash(passage.getBytes(StandardCharsets.UTF_8)).substring(0, ID_LENGTH);
		List<Segment> segments = new ArrayList<>();
		Matcher matcher = SENTENCE.matcher(passage);
		while (matcher.find()) {
			String raw = matcher.group();
			String text = raw.strip();
			if (!text.isEmpty()) {
				int from = matcher.start() + raw.length() - raw.stripLeading().length();
				int start = passage.codePointCount(0, from);
				segments.add(new Segment(id + "-" + start, text, start, start + text.codePointCount(0, text.length())));
			}
		}
		String note = state.material == null || state.material.focusNote() == null ? "" : state.material.focusNote();
		return new Sound(id, segments, state.soundFocus == null ? "rhythm" : state.soundFocus,
				state.soundTarget == null ? "" : state.soundTarget, note);
	}

	static String passage(PracticeState state) {
		return state.material == null ? state.inputMaterial : state.material.passage();
	}

	/** The text of a segment. */
	static String reference(PracticeState state, String segment) {
		String passage = passage(state);
		if (WHOLE.equals(segment) && !passage.isBlank()) {
			return passage;
		}
		return sound(state).segments()
			.stream()
			.filter(candidate -> candidate.id().equals(segment))
			.map(Segment::text)
			.findFirst()
			.orElseThrow(PracticeErrors::invalidSelection);
	}

	static Material checked(Material material) {
		if (WritingRules.blank(material.title()) || material.title().length() > 200
				|| WritingRules.blank(material.passage()) || material.passage().length() > LONGEST_TEXT
				|| material.focusNote() == null || material.focusNote().length() > 1000) {
			throw new Attempts.Unusable();
		}
		return new Material(material.title().strip(), material.passage().strip(), material.focusNote().strip());
	}

	/** Remarks must quote the reference, and are only allowed when the recording could be judged. */
	static Reviewed checked(Reviewed feedback, String reference) {
		List<Observation> observations = feedback.observations() == null ? List.of() : feedback.observations();
		boolean reviewed = REVIEWED.equals(feedback.status());
		if (WritingRules.blank(feedback.status()) || WritingRules.blank(feedback.summary())
				|| WritingRules.blank(feedback.nextStep()) || observations.size() > 3
				|| !reviewed && !observations.isEmpty() || reviewed && WritingRules.blank(feedback.transcript())) {
			throw new Attempts.Unusable();
		}
		for (Observation observation : observations) {
			if (observation == null || WritingRules.blank(observation.quote())
					|| !reference.contains(observation.quote()) || WritingRules.blank(observation.explanation())
					|| WritingRules.blank(observation.practice())) {
				throw new Attempts.Unusable();
			}
		}
		return new Reviewed(feedback.status(), feedback.summary(),
				feedback.transcript() == null ? "" : feedback.transcript(), observations, feedback.nextStep(),
				feedback.valid());
	}

	static String hash(byte[] content) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
		}
		catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException(ex);
		}
	}

}
