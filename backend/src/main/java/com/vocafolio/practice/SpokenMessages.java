package com.vocafolio.practice;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

import com.vocafolio.practice.PracticeState.Message;

/**
 * Keeps the transcript of a live conversation. The browser sends each recognised sentence, and
 * sends it again when it changes or the answer got lost; nothing is stored twice or out of order.
 */
final class SpokenMessages {

	/**
	 * The browser ends the call at the limit of a chat. What was said until then still arrives, so
	 * the transcript may get a little longer.
	 */
	private static final int MAX_MESSAGES = 500;

	private static final int MAX_CHARACTERS = 150_000;

	private SpokenMessages() {
	}

	static List<Message> record(List<Message> messages, PracticeRequests.Action said, Instant now) {
		if (said.text() == null || said.text().isBlank()) {
			throw PracticeErrors.emptyText();
		}
		if (said.messageId() == null || said.sequence() == null || said.role() == null) {
			throw PracticeErrors.invalidSelection();
		}
		int revision = Objects.requireNonNullElse(said.messageRevision(), 1);
		int characters = said.text().length();
		List<Message> result = new ArrayList<>();
		for (Message message : numbered(messages)) {
			boolean same = message.id().equals(said.messageId());
			if (same != message.sequence().equals(said.sequence()) || same && !message.role().equals(said.role())) {
				throw PracticeErrors.invalidSelection();
			}
			if (!same) {
				characters += message.text().length();
				result.add(message);
			}
			// The learner's correction and a newer version win over one that arrives late.
			else if (Boolean.TRUE.equals(message.edited()) || revision <= revision(message)) {
				return messages;
			}
		}
		if (result.size() >= MAX_MESSAGES || characters > MAX_CHARACTERS) {
			throw PracticeErrors.chatLimit();
		}
		result.add(new Message(said.messageId(), said.role(), said.text(),
				Objects.requireNonNullElse(said.capturedAt(), now).toString(), null, null, said.model(), null,
				said.sequence(), revision, Objects.requireNonNullElse(said.transcriptStatus(), Message.FINAL),
				Boolean.TRUE.equals(said.interrupted()), null, null));
		result.sort(Comparator.comparing(Message::sequence));
		return List.copyOf(result);
	}

	/** Replaces what was recognised by what the learner says they said; the recognised text is kept. */
	static List<Message> correct(List<Message> messages, String id, String text) {
		if (text == null || text.isBlank()
				|| messages.stream().noneMatch(message -> message.id().equals(id) && message.fromLearner())) {
			throw PracticeErrors.invalidSelection();
		}
		return numbered(messages).stream()
			.map(message -> !message.id().equals(id) ? message
					: new Message(id, message.role(), text, message.createdAt(), message.notes(), message.clientId(),
							message.model(), message.correction(), message.sequence(), revision(message) + 1,
							Message.FINAL, message.interrupted(), true,
							Objects.requireNonNullElse(message.originalText(), message.text())))
			.toList();
	}

	private static int revision(Message message) {
		return Objects.requireNonNullElse(message.messageRevision(), 1);
	}

	/** The oldest conversations have no numbers; their order is the number. */
	private static List<Message> numbered(List<Message> messages) {
		List<Message> result = new ArrayList<>();
		for (Message message : messages) {
			result.add(message.sequence() != null ? message
					: new Message(message.id(), message.role(), message.text(), message.createdAt(), message.notes(),
							message.clientId(), message.model(), message.correction(), result.size(),
							message.messageRevision(), message.transcriptStatus(), message.interrupted(),
							message.edited(), message.originalText()));
		}
		return result;
	}

}
