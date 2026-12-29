package com.vocafolio.practice;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.vocafolio.ai.Attempts;
import com.vocafolio.common.WordCount;
import com.vocafolio.practice.PracticeState.Evidence;
import com.vocafolio.practice.PracticeState.Feedback;
import com.vocafolio.practice.PracticeState.Message;
import com.vocafolio.practice.PracticeState.Note;

import tools.jackson.databind.json.JsonMapper;

/** Checks what the AI says about a chat or a live conversation. Only what the learner really wrote may be quoted. */
final class ChatRules {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	/** Below this many words an analysis says little about the learner. */
	private static final int LIMITED_WORDS = 30;

	private static final int TITLE_LENGTH = 80;

	private ChatRules() {
	}

	/** The oldest archived chats have messages without ids; they get their position as id. */
	static List<Message> withIds(List<Message> messages) {
		if (messages == null) {
			return List.of();
		}
		List<Message> result = new ArrayList<>();
		for (Message message : messages) {
			result.add(message.id() == null ? message.withId("legacy-" + result.size()) : message);
		}
		return List.copyOf(result);
	}

	/**
	 * Identifies a conversation, to notice messages added after its analysis. Analyses
	 * are stored with it, so another way of computing it would make them all look outdated.
	 * @param spoken a live conversation, whose messages can also change their status
	 */
	static String snapshot(List<Message> messages, boolean spoken) {
		String text = messages.stream()
			.map(message -> (spoken
					? Stream.<Object>of(message.id(), message.role(), message.text(),
							Objects.requireNonNullElse(message.transcriptStatus(), Message.FINAL),
							Boolean.TRUE.equals(message.interrupted()))
					: Stream.<Object>of(message.id(), message.role(), message.text()))
				.map(JSON::writeValueAsString)
				.collect(Collectors.joining(", ", "[", "]")))
			.collect(Collectors.joining(", ", "[", "]"));
		try {
			return HexFormat.of()
				.formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException(ex);
		}
	}

	/** Keeps the notes that quote the message; a wrong note is dropped, not worth another call. */
	static List<Note> notes(List<Note> notes, String message) {
		return WritingRules.present(notes)
			.stream()
			.filter(note -> WritingRules.quoted(note.quote(), message) && !WritingRules.blank(note.explanation()))
			.limit(2)
			.toList();
	}

	static Feedback checked(PracticeDrafts.Analysis analysis, List<Message> messages, boolean spoken) {
		Map<String, String> said = messages.stream()
			.filter(Message::assessable)
			.collect(Collectors.toMap(Message::id, Message::text, (first, second) -> first));
		List<Evidence> evidence = WritingRules.present(analysis.evidence());
		boolean supported = evidence.stream()
			.allMatch(row -> WritingRules.quoted(row.quote(),
					said.getOrDefault(Objects.toString(row.messageId(), ""), ""))
					&& !WritingRules.blank(row.explanation())
					&& Set.of("error", "style", "strength").contains(Objects.toString(row.kind(), "")));
		if (!supported || !Boolean.TRUE.equals(analysis.valid()) || WritingRules.blank(analysis.title())
				|| WritingRules.blank(analysis.summary()) || WritingRules.blank(analysis.nextStep())) {
			throw new Attempts.Unusable();
		}
		String title = analysis.title().strip();
		if (title.codePointCount(0, title.length()) > TITLE_LENGTH) {
			title = title.substring(0, title.offsetByCodePoints(0, TITLE_LENGTH)).strip();
		}
		int words = said.values().stream().mapToInt(WordCount::of).sum();
		return new Feedback(title, analysis.summary().strip(), WritingRules.texts(analysis.strengths(), 5),
				WritingRules.texts(analysis.improvements(), 3), "", null, null, null, null, true, null, null, evidence,
				analysis.nextStep().strip(), snapshot(messages, spoken), said.size(), words < LIMITED_WORDS);
	}

}
