package com.vocafolio.practice;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.vocafolio.ai.Attempts;
import com.vocafolio.practice.PracticeState.Feedback;
import com.vocafolio.practice.PracticeState.Note;

import org.springframework.stereotype.Component;

import tools.jackson.databind.json.JsonMapper;

/** Talks with the learner and analyses the conversation. A second AI call checks an analysis. */
@Component
class ChatPartner {

	/** @param notes on the learner's message, not on the reply */
	record Answer(String reply, List<Note> notes) {
	}

	/** The last three only for spoken messages. */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	private record Turn(String id, String role, String text, String transcriptStatus, Boolean interrupted,
			Boolean edited) {
	}

	private final PracticeAi ai;

	private final JsonMapper json;

	ChatPartner(PracticeAi ai, JsonMapper json) {
		this.ai = ai;
		this.json = json;
	}

	/** A live conversation has no separate input, so the data follows the instruction. */
	String liveInstruction(PracticeState state) {
		return PracticePrompts.LIVE + "\n\ninput = " + json.writeValueAsString(source(state));
	}

	Answer answer(Long userId, String model, PracticeState state, String text) {
		Map<String, Object> source = source(state);
		source.put("student_message", text);
		return Attempts.twice(source, input -> {
			PracticeDrafts.Reply reply = ai.ask(userId, model, "chat_reply", PracticePrompts.REPLY, input,
					PracticeSchemas.REPLY, PracticeDrafts.Reply.class);
			if (WritingRules.blank(reply.reply())) {
				throw new Attempts.Unusable();
			}
			return new Answer(reply.reply().strip(), ChatRules.notes(reply.notes(), text));
		});
	}

	String hint(Long userId, String model, PracticeState state) {
		Map<String, Object> source = source(state);
		source.put("draft", state.draft);
		return ai.hint(userId, model, "chat_hint", PracticePrompts.CHAT_HINT, source);
	}

	Feedback analyse(Long userId, String model, PracticeState state, boolean spoken) {
		String analyse = PracticePrompts.ANALYSE + (spoken ? PracticePrompts.TRANSCRIPT_ONLY : "");
		String audit = PracticePrompts.ANALYSE_AUDIT + (spoken ? PracticePrompts.TRANSCRIPT_ONLY : "");
		Map<String, Object> source = source(state);
		return Attempts.twice(source, input -> {
			PracticeDrafts.Analysis draft = ai.ask(userId, model, "chat_analysis", analyse, input,
					PracticeSchemas.ANALYSIS, PracticeDrafts.Analysis.class);
			Map<String, Object> review = new LinkedHashMap<>(source);
			review.put("draft", draft);
			PracticeDrafts.Analysis audited = ai.ask(userId, model, "chat_analysis_audit", audit, review, PracticeSchemas.ANALYSIS_AUDIT,
					PracticeDrafts.Analysis.class);
			return ChatRules.checked(audited, state.messages, spoken);
		});
	}

	private static Map<String, Object> source(PracticeState state) {
		Map<String, Object> context = new LinkedHashMap<>();
		context.put("target", state.targetLanguage);
		context.put("native", state.nativeLanguage);
		context.put("level", state.level);
		context.put("topic", state.topic);
		context.put("vocabulary", state.wordContext);
		context.put("grammar_topics", state.topicContext);
		context.put("input_material", state.inputMaterial);
		Map<String, Object> source = new LinkedHashMap<>();
		source.put("context", context);
		source.put("conversation",
				state.messages.stream()
					.map(message -> new Turn(message.id(), message.role(), message.text(), message.transcriptStatus(),
							message.interrupted(), message.edited()))
					.toList());
		return source;
	}

}
