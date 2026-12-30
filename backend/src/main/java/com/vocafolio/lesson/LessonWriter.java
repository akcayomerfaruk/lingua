package com.vocafolio.lesson;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiException;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.ai.Attempts;
import com.vocafolio.entry.EntryKind;
import com.vocafolio.lesson.LessonDraft.Group;
import com.vocafolio.lesson.LessonDraft.Slot;
import com.vocafolio.notebook.NotebookInfo;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Lets the AI write lesson material in fixed steps. One call writes. Code checks the form. A second
 * call sees only the translations and says them in the target language, which shows where a translation
 * leads somewhere else. Then the {@link LessonEditor} answers the same questions about every single
 * sentence. Only the sentences that fail are written again.
 */
@Component
class LessonWriter {

	private static final Logger log = LoggerFactory.getLogger(LessonWriter.class);

	private static final int MAX_REPAIRS = 4;

	/** Later repairs only mend what is really wrong, see {@link DraftCheck#defects}. */
	private static final int STRICT_REPAIRS = 2;

	private static final Duration WRITE_TIMEOUT = Duration.ofSeconds(90);

	private static final Duration REPAIR_TIMEOUT = Duration.ofSeconds(45);

	private static final Duration BACK_TIMEOUT = Duration.ofSeconds(30);

	private static final Duration REVIEW_TIMEOUT = Duration.ofSeconds(20);

	/** All calls together, because a browser waits three minutes for a lesson. */
	private static final Duration ALL_CALLS = Duration.ofSeconds(170);

	private static final Duration SHORTEST_CALL = Duration.ofSeconds(1);

	/** After this there is too little time left to write and check once more. */
	private static final Duration LAST_REPAIR_BEGINS = Duration.ofSeconds(100);

	private final AiAssistant ai;

	private final LessonEditor editor;

	LessonWriter(AiAssistant ai, LessonEditor editor) {
		this.ai = ai;
		this.editor = editor;
	}

	/**
	 * What to write about.
	 * @param previousSentences must not appear again
	 * @param words how long the sentences of the exercises should be
	 */
	record Task(NotebookInfo notebook, EntryKind kind, LessonSource source, LessonPart part,
			List<String> previousSentences, WordRange words) {
	}

	private record BackTranslation(List<String> sentences) {
	}

	private record Checked(DraftSentence sentence, SentenceReview review) {

		Checked better(Checked other) {
			if (review.tolerable() != other.review.tolerable()) {
				return review.tolerable() ? this : other;
			}
			return review.weakest() >= other.review.weakest() ? this : other;
		}

	}

	/** What must be written again. */
	private record Defects(List<String> teaching, Map<Slot, List<String>> sentences) {

		boolean none() {
			return teaching.isEmpty() && sentences.isEmpty();
		}

		Amount amount() {
			return new Amount(!teaching.isEmpty(), in(Group.EXAMPLES), in(Group.ARRANGE), in(Group.WRITE));
		}

		private int in(Group group) {
			return (int) sentences.keySet().stream().filter(slot -> slot.group() == group).count();
		}

	}

	LessonDraft write(Long userId, String model, Task task) {
		long start = System.nanoTime();
		long end = start + ALL_CALLS.toNanos();
		LessonDraft draft = first(userId, model, task, end);
		boolean teachingOpen = draft.teaching() != null;
		Set<Slot> open = new LinkedHashSet<>(draft.slots());
		Boolean reachable = null;
		boolean mendingFailed = false;
		Map<Slot, Checked> best = new HashMap<>();
		LessonDraft usable = null;
		for (int repairs = 0;; repairs++) {
			boolean repairable = repairs < MAX_REPAIRS && System.nanoTime() - start < LAST_REPAIR_BEGINS.toNanos();
			boolean strict = !mendingFailed && repairable && repairs < STRICT_REPAIRS;
			Defects defects = codeDefects(task, draft, open, strict);
			// Such defects are only a pity, so a repair that fails must not cost the whole lesson.
			boolean optional = strict && !defects.none() && codeDefects(task, draft, open, false).none();
			if (defects.none()) {
				draft = DraftCheck.tidied(draft, task.kind(), task.source().term());
				List<Slot> checked = List.copyOf(open);
				List<String> back = checked.isEmpty() ? List.of()
						: translatedBack(userId, model, task, checked.stream().map(draft::get).toList(), end);
				Map<Slot, String> lost = lost(task, draft, checked, back);
				if (reachable == null) {
					reachable = 2 * lost.size() <= checked.size();
				}
				LessonEditor.Review review = editor.review(task.notebook(), task.kind(), task.source(),
						teachingOpen ? draft.teaching() : null, checked.stream().map(draft::get).toList(), back,
						within(REVIEW_TIMEOUT, end));
				for (int i = 0; i < checked.size(); i++) {
					List<String> orders = review.orders().get(i);
					draft = draft.with(checked.get(i), item -> item.withAccepted(orders));
					best.merge(checked.get(i), new Checked(draft.get(checked.get(i)), review.sentences().get(i)),
							Checked::better);
				}
				defects = defects(review, checked, reachable ? lost : Map.of());
				if (defects.none()) {
					return draft;
				}
				LessonDraft now = usable(draft, review, defects, best);
				usable = now == null ? usable : now;
				teachingOpen = !defects.teaching().isEmpty();
				open = new LinkedHashSet<>(defects.sentences().keySet());
			}
			log.info("Lesson material has {} sentence(s) to write again, teaching {}", defects.sentences().size(),
					defects.teaching().isEmpty() ? "is right" : "too");
			if (!repairable) {
				if (usable != null) {
					return usable;
				}
				throw AiException.invalidResponse();
			}
			try {
				draft = repaired(userId, model, task, draft, defects, end);
			}
			catch (AiException ex) {
				if (!optional && usable == null) {
					throw ex;
				}
				log.info("The repair failed, going on without it: {}", ex.getCode());
				if (!optional) {
					return usable;
				}
				mendingFailed = true;
			}
		}
	}

	/**
	 * The material with the best version of every sentence that is still refused. Null if one of them, or
	 * the explanation, would teach something wrong; a lesson that does not open is better than that.
	 */
	private static LessonDraft usable(LessonDraft draft, LessonEditor.Review review, Defects defects,
			Map<Slot, Checked> best) {
		if (!review.untrue().isEmpty()) {
			return null;
		}
		LessonDraft usable = draft;
		for (Slot slot : defects.sentences().keySet()) {
			Checked version = best.get(slot);
			if (!version.review().tolerable()) {
				return null;
			}
			usable = usable.with(slot, item -> version.sentence());
		}
		return usable;
	}

	private static Defects codeDefects(Task task, LessonDraft draft, Set<Slot> open, boolean strict) {
		return new Defects(List.of(), DraftCheck.defects(draft, open, task.kind(), task.source().term(),
				task.previousSentences(), task.words(), strict));
	}

	private LessonDraft first(Long userId, String model, Task task, long end) {
		Amount amount = task.part().amount();
		Map<String, Object> input = context(task);
		input.put("exercise_words", task.words().lengths(Math.max(amount.arrange(), amount.write())));
		return Attempts.twice(input, given -> generated(userId, "write_" + task.part().name().toLowerCase(Locale.ROOT),
				model, amount, LessonPrompts.generation(task.kind(), task.source().partOfSpeech(), amount), given,
				within(WRITE_TIMEOUT, end)));
	}

	private LessonDraft repaired(Long userId, String model, Task task, LessonDraft draft, Defects defects,
			long end) {
		Amount amount = defects.amount();
		Map<String, Object> input = context(task);
		input.put("exercise_words", task.words());
		input.put("kept_sentences", draft.slots()
			.stream()
			.filter(slot -> !defects.sentences().containsKey(slot))
			.map(slot -> draft.get(slot).sentence())
			.toList());
		if (amount.teaching()) {
			input.put("rejected_teaching", Map.of("teaching", draft.teaching(), "problems", defects.teaching()));
		}
		input.put("rejected", defects.sentences().entrySet().stream().map(defect -> {
			Map<String, Object> rejected = new LinkedHashMap<>();
			rejected.put("group", defect.getKey().group().name().toLowerCase(Locale.ROOT));
			rejected.put("item", draft.get(defect.getKey()));
			rejected.put("problems", defect.getValue());
			return rejected;
		}).toList());
		LessonDraft replacement = Attempts.twice(input, given -> generated(userId, "rewrite_sentences", model,
				amount, LessonPrompts.repair(task.kind(), task.source().partOfSpeech(), amount), given,
				within(REPAIR_TIMEOUT, end)));
		return draft.withReplaced(defects.sentences().keySet(), replacement);
	}

	private LessonDraft generated(Long userId, String operation, String model, Amount amount,
			String instruction, Map<String, Object> input, Duration timeout) {
		LessonDraft draft = ai.generate(userId, new AiRequest<>(operation, model, instruction, input,
				LessonSchemas.draft(amount), LessonDraft.class, timeout));
		DraftCheck.requireComplete(draft, amount);
		return draft;
	}

	/** What somebody writes who knows neither the sentence nor the studied word. */
	private List<String> translatedBack(Long userId, String model, Task task, List<DraftSentence> sentences,
			long end) {
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("target_language", LessonContext.languageName(task.notebook().targetLanguage()));
		input.put("native_language", LessonContext.languageName(task.notebook().nativeLanguage()));
		input.put("sentences", sentences.stream().map(DraftSentence::translation).toList());
		return Attempts.twice(input, given -> {
			BackTranslation back = ai.generate(userId, new AiRequest<>("translate_back", model,
					LessonPrompts.BACK_TRANSLATION, given, LessonSchemas.backTranslation(sentences.size()),
					BackTranslation.class, within(BACK_TIMEOUT, end)));
			if (back.sentences() == null || back.sentences().size() != sentences.size()
					|| back.sentences().stream().anyMatch(text -> text == null || text.isBlank())) {
				throw new Attempts.Unusable("sentences must have one translation for every given sentence.");
			}
			return back.sentences();
		});
	}

	/**
	 * Sentences whose translation did not lead back to the studied word. If most of them are lost, the
	 * native language usually calls for a more common word; then only the editor can tell. The same goes
	 * for a sentence that holds the word in another form.
	 */
	private static Map<Slot, String> lost(Task task, LessonDraft draft, List<Slot> slots, List<String> back) {
		Map<Slot, String> lost = new LinkedHashMap<>();
		if (task.kind() == EntryKind.TOPIC) {
			return lost;
		}
		String term = task.source().term();
		for (int i = 0; i < slots.size(); i++) {
			if (Sentences.containsInOrder(draft.get(slots.get(i)).sentence(), term)
					&& !Sentences.containsBeginnings(back.get(i), term)) {
				lost.put(slots.get(i), back.get(i));
			}
		}
		return lost;
	}

	private static Duration within(Duration most, long end) {
		Duration left = Duration.ofNanos(end - System.nanoTime());
		if (left.compareTo(SHORTEST_CALL) < 0) {
			return SHORTEST_CALL;
		}
		return left.compareTo(most) < 0 ? left : most;
	}

	private static Defects defects(LessonEditor.Review review, List<Slot> slots, Map<Slot, String> lost) {
		Map<Slot, List<String>> sentences = new LinkedHashMap<>();
		for (int i = 0; i < slots.size(); i++) {
			List<String> problems = review.sentences().get(i).problems();
			String other = lost.get(slots.get(i));
			if (other != null) {
				problems.add("Somebody who saw only the translation wrote \"" + other
						+ "\". Choose a situation in which only the studied word fits.");
			}
			if (!problems.isEmpty()) {
				sentences.put(slots.get(i), problems);
			}
		}
		List<String> teaching = new ArrayList<>();
		review.untrue().forEach(text -> teaching.add("This is not true: " + text));
		review.misspelled().forEach(text -> teaching.add("This has a spelling or grammar mistake: " + text));
		return new Defects(teaching, sentences);
	}

	private static Map<String, Object> context(Task task) {
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("context", LessonContext.of(task.notebook(), task.kind(), task.source()));
		input.put("previous_sentences", task.previousSentences());
		return input;
	}

}
