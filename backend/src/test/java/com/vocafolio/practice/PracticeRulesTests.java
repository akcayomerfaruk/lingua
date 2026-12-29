package com.vocafolio.practice;

import static com.vocafolio.practice.BrowserPractice.COMPANY;
import static com.vocafolio.practice.BrowserPractice.PLACE;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import com.vocafolio.ai.Attempts;
import com.vocafolio.practice.PracticeState.Assignment;
import com.vocafolio.practice.PracticeState.Correction;
import com.vocafolio.practice.PracticeState.Evidence;
import com.vocafolio.practice.PracticeState.Message;
import com.vocafolio.practice.PracticeState.Note;
import com.vocafolio.practice.PracticeState.Requirement;

import org.junit.jupiter.api.Test;

class PracticeRulesTests {

	private static final String TEXT = "Ieri sono andato al mare con mia sorella e abbiamo mangiato un gelato.";

	private static final String LENGTH = "10-40 kelime yaz";

	/** As tasks were stored when the length was still a sentence of the AI. */
	private static final Assignment TASK = task(List.of(PLACE, COMPANY, LENGTH), 10, 40, LENGTH);

	@Test
	void aTaskNeedsDistinctRequirementsAndARealLength() {
		var task = task(List.of(PLACE, COMPANY), 10, 40, null);
		assertThat(WritingRules.checked(task)).isEqualTo(task);
		assertUnusable(() -> WritingRules.checked(task(List.of(), 10, 40, null)));
		assertUnusable(() -> WritingRules.checked(task(List.of(PLACE, PLACE), 10, 40, null)));
		assertUnusable(() -> WritingRules.checked(task(List.of(PLACE), 50, 40, null)));
		assertUnusable(() -> WritingRules.checked(task(List.of(PLACE), 5, 40, null)));
	}

	@Test
	void theLengthIsMeasuredWithoutTheAi() {
		var task = task(List.of(PLACE), 10, 40, null);
		var feedback = WritingRules.checked(feedback(List.of(row(PLACE, "met", "mare")), List.of(), "preserved"),
				"Il mare è bello.", task);
		assertThat(feedback.requirements()).extracting(Requirement::status).containsExactly("met", "missing");
		assertThat(feedback.requirements().getLast().requirement()).isNull();
		assertThat(feedback.requirements().getLast().measurement().count()).isEqualTo(4);
		assertThat(feedback.taskStatus()).isEqualTo("incomplete");
		assertUnusable(() -> WritingRules.checked(
				feedback(List.of(row(PLACE, "met", "mare"), row(COMPANY, "missing", "")), List.of(), "preserved"), TEXT,
				task));
	}

	@Test
	void theLengthOfAnOlderTaskIsCountedNotBelieved() {
		var rows = List.of(row(LENGTH, "missing", ""), row(PLACE, "met", "al mare"), row(COMPANY, "met", "mia sorella"));
		var feedback = WritingRules.checked(feedback(rows, List.of(), "preserved"), TEXT, TASK);
		assertThat(feedback.taskStatus()).isEqualTo("complete");
		assertThat(feedback.wordCount()).isEqualTo(13);
		assertThat(feedback.requirements()).extracting(Requirement::requirement)
			.as("in the order of the task")
			.containsExactly(PLACE, COMPANY, LENGTH);
		assertThat(feedback.requirements().getLast().measurement().count()).isEqualTo(13);

		var tooShort = WritingRules.checked(
				feedback(List.of(row(PLACE, "met", "mare"), row(COMPANY, "uncertain", ""), row(LENGTH, "met", "")),
						List.of(), "preserved"),
				"Il mare è bello.", TASK);
		assertThat(tooShort.taskStatus()).isEqualTo("incomplete");
	}

	@Test
	void everyRequirementIsJudgedOnceWithAQuoteFromTheText() {
		assertUnusable(() -> assess(row(PLACE, "met", "mare"), row(LENGTH, "met", "")));
		assertUnusable(() -> assess(row(PLACE, "met", "mare"), row(PLACE, "met", "mare"), row(LENGTH, "met", "")));
		assertUnusable(() -> assess(row(PLACE, "met", ""), row(COMPANY, "missing", ""), row(LENGTH, "met", "")));
		assertUnusable(
				() -> assess(row(PLACE, "met", "montagna"), row(COMPANY, "missing", ""), row(LENGTH, "met", "")));
		assertUnusable(() -> WritingRules.checked(
				feedback(List.of(), List.of(new Correction("ho visto", "vidi", "Yanlış", "error")), "preserved"), TEXT,
				null));
	}

	@Test
	void aRevisionThatChangesFactsIsWithheld() {
		var kept = WritingRules.checked(feedback(List.of(), List.of(), "preserved"), TEXT, null);
		assertThat(kept.revision()).isEqualTo("Sono andato al mare.");
		assertThat(kept.revisionWithheld()).isFalse();
		assertThat(kept.taskStatus()).as("no task, no status").isNull();

		var withheld = WritingRules.checked(feedback(List.of(), List.of(), "uncertain"), TEXT, null);
		assertThat(withheld.revision()).isEmpty();
		assertThat(withheld.revisionWithheld()).isTrue();
	}

	@Test
	void onlyNotesThatQuoteTheMessageAreKept() {
		var real = new Note("minor", "ho andato", "Essere kullan.", "sono andato");
		var invented = new Note("major", "ho visto", "Yok.", "");
		assertThat(ChatRules.notes(List.of(invented, real), "Ieri ho andato al mare")).containsExactly(real);
		assertThat(ChatRules.notes(null, "Ciao")).isEmpty();
	}

	@Test
	void anAnalysisMayQuoteOnlyTheLearner() {
		var messages = List.of(message("a1", "user", "Ieri sono andato al mare"), message("a2", "assistant", "Bello!"));
		var checked = ChatRules.checked(analysis("a1", "al mare", true), messages, false);
		assertThat(checked.limitedSample()).isTrue();
		assertThat(checked.messageCount()).isEqualTo(1);
		assertThat(checked.transcriptSnapshot()).isEqualTo(ChatRules.snapshot(messages, false));
		assertUnusable(() -> ChatRules.checked(analysis("a2", "Bello!", true), messages, false));
		assertUnusable(() -> ChatRules.checked(analysis("a1", "Bello!", true), messages, false));
		assertUnusable(() -> ChatRules.checked(analysis("a1", "al mare", false), messages, false));
	}

	@Test
	void theFingerprintOfAConversationStaysTheSame() {
		// Analyses in the database are stored with this value.
		assertThat(ChatRules
			.snapshot(List.of(message("a1", "user", "Ciao \"Anna\"\nperché?"), message("a2", "assistant", "Bene")), false))
			.isEqualTo("dc7cc8a81a4f7628b9d30ed62837225ac0ae2b430b3ef1d22b939bb95fcdd723");
	}

	@Test
	void halfASentenceIsNoEvidenceInALiveConversation() {
		var messages = List.of(spoken("a1", "Vado al mare", Message.FINAL), spoken("a2", "E poi", Message.PARTIAL));
		assertThat(ChatRules.checked(analysis("a1", "al mare", true), messages, true).messageCount()).isEqualTo(1);
		assertUnusable(() -> ChatRules.checked(analysis("a2", "E poi", true), messages, true));
	}

	@Test
	void oldMessagesGetTheirPositionAsId() {
		assertThat(ChatRules.withIds(List.of(message(null, "user", "Ciao"), message(null, "assistant", "Ciao!"))))
			.extracting(Message::id)
			.containsExactly("legacy-0", "legacy-1");
	}

	private static void assertUnusable(org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
		assertThatThrownBy(call).isInstanceOf(Attempts.Unusable.class);
	}

	private static void assess(Requirement... rows) {
		WritingRules.checked(feedback(List.of(rows), List.of(), "preserved"), TEXT, TASK);
	}

	private static Assignment task(List<String> requirements, int min, int max, String length) {
		return new Assignment("Una giornata", "Gününü anlat.", "Arkadaşın", "Paylaşmak", List.of("Nerede?", "Kim?"),
				requirements, min, max, length);
	}

	private static Requirement row(String requirement, String status, String evidence) {
		return new Requirement(requirement, status, evidence, "Açıklama", null, null);
	}

	private static PracticeDrafts.WritingFeedback feedback(List<Requirement> rows, List<Correction> corrections,
			String faithful) {
		return new PracticeDrafts.WritingFeedback("Özet", List.of("Açık"), List.of(), "Sono andato al mare.", rows,
				corrections, true, faithful);
	}

	private static PracticeDrafts.Analysis analysis(String messageId, String quote, boolean valid) {
		return new PracticeDrafts.Analysis("Deniz", "Özet", List.of(), List.of(),
				List.of(new Evidence(messageId, quote, "Açıklama", "", "strength")), "Dünü anlat.", valid);
	}

	private static Message spoken(String id, String text, String status) {
		return new Message(id, Message.USER, text, null, null, null, null, null, 0, 1, status, false, null, null);
	}

	private static Message message(String id, String role, String text) {
		return new Message(id, role, text, null, null, null, null, null);
	}

}
