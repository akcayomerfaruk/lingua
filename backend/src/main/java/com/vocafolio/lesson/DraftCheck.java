package com.vocafolio.lesson;

import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.vocafolio.ai.Attempts;
import com.vocafolio.entry.EntryKind;
import com.vocafolio.lesson.LessonDraft.Group;
import com.vocafolio.lesson.LessonDraft.Slot;

/** The rules code can check without understanding the language. */
final class DraftCheck {

	static final int EXAMPLES = 6;

	static final int EXERCISES = 5;

	static final int MAX_PATTERNS = 4;

	static final int MAX_ALTERNATIVES = 7;

	private static final int MAX_WORDS = 60;

	private DraftCheck() {
	}

	/** Refuses material that is not even complete. */
	static void requireComplete(LessonDraft draft, Amount amount) {
		if (amount.teaching()) {
			requireTeaching(draft.teaching());
		}
		for (Group group : Group.values()) {
			if (draft.group(group).size() != amount.of(group)) {
				throw new Attempts.Unusable(
						group.name().toLowerCase(Locale.ROOT) + " must have exactly " + amount.of(group) + " items.");
			}
		}
		for (Slot slot : draft.slots()) {
			DraftSentence item = draft.get(slot);
			requireText("sentence", item.sentence(), 500);
			requireText("translation", item.translation(), 600);
			if (slot.group() == Group.EXAMPLES) {
				requireText("collocation", item.collocation(), 200);
			}
			int words = Sentences.tokens(item.sentence()).size();
			if (words < 2 || words > MAX_WORDS) {
				throw new Attempts.Unusable("A sentence must have 2 to " + MAX_WORDS + " words.");
			}
		}
	}

	/**
	 * What code finds wrong with the sentences in {@code slots}.
	 * @param all false to let pass what is only a pity: a wrong length, too many sentences of one kind,
	 * or parts that cannot be used. A lesson that does not open would be worse.
	 */
	static Map<Slot, List<String>> defects(LessonDraft draft, Collection<Slot> slots, EntryKind kind, String term,
			List<String> previousSentences, WordRange words, boolean all) {
		Map<Slot, List<String>> defects = new LinkedHashMap<>();
		Map<String, Slot> seen = new HashMap<>();
		previousSentences.forEach(sentence -> seen.put(Sentences.key(sentence), null));
		draft.slots()
			.stream()
			.filter(slot -> !slots.contains(slot))
			.forEach(slot -> seen.put(Sentences.key(draft.get(slot).sentence()), slot));
		Map<Group, Map<SentenceForm, Integer>> forms = new EnumMap<>(Group.class);
		for (Slot slot : draft.slots()) {
			DraftSentence item = draft.get(slot);
			List<String> problems = new ArrayList<>();
			int alike = item.form() == null ? 0
					: forms.computeIfAbsent(slot.group(), group -> new EnumMap<>(SentenceForm.class))
						.merge(item.form(), 1, Integer::sum);
			if (!slots.contains(slot)) {
				continue;
			}
			String key = Sentences.key(item.sentence());
			if (seen.containsKey(key)) {
				problems.add("This sentence was used before; write another one.");
			}
			seen.put(key, slot);
			if (all && slot.group() != Group.EXAMPLES) {
				if (!words.admits(item.sentence())) {
					problems.add("It has " + Sentences.tokens(item.sentence()).size() + " words, not " + words.min() + " to "
							+ words.max() + ".");
				}
				if (alike > SentenceForm.MOST_ALIKE) {
					problems.add("Too many sentences have this form; use another one.");
				}
				if (slot.group() == Group.WRITE) {
					problems.addAll(PartsCheck.problems(item, kind, term));
				}
			}
			if (!problems.isEmpty()) {
				defects.put(slot, problems);
			}
		}
		return defects;
	}

	/** Drops alternatives that are none, and parts that would make a wrong hint. */
	static LessonDraft tidied(LessonDraft draft, EntryKind kind, String term) {
		LessonDraft tidied = draft;
		for (Slot slot : draft.slots()) {
			tidied = switch (slot.group()) {
				case EXAMPLES -> tidied;
				case ARRANGE -> tidied.with(slot, item -> item.withParts(List.of()).withAccepted(alternatives(item)));
				case WRITE -> tidied.with(slot, item -> item.withAccepted(List.of())
					.withParts(PartsCheck.problems(item, kind, term).isEmpty() ? item.parts() : List.of()));
			};
		}
		return tidied;
	}

	/** Other orders of the same words, each only once. */
	private static List<String> alternatives(DraftSentence item) {
		List<String> words = Sentences.words(item.sentence()).stream().sorted().toList();
		Map<String, String> byKey = new LinkedHashMap<>();
		item.accepted()
			.stream()
			.filter(answer -> Sentences.words(answer).stream().sorted().toList().equals(words))
			.forEach(answer -> byKey.putIfAbsent(Sentences.key(answer), answer.strip()));
		byKey.remove(Sentences.key(item.sentence()));
		return byKey.values().stream().limit(MAX_ALTERNATIVES).toList();
	}

	private static void requireTeaching(Teaching teaching) {
		if (teaching == null) {
			throw new Attempts.Unusable("teaching is missing.");
		}
		requireText("teaching.overview", teaching.overview(), 1000);
		if (teaching.patterns().isEmpty() || teaching.patterns().size() > MAX_PATTERNS) {
			throw new Attempts.Unusable("teaching.patterns must have 1 to " + MAX_PATTERNS + " items.");
		}
		teaching.patterns().forEach(pattern -> {
			requireText("teaching.patterns.form", pattern.form(), 180);
			requireText("teaching.patterns.explanation", pattern.explanation(), 400);
		});
		requireLength("teaching.usage_note", teaching.usageNote(), 500);
		requireLength("teaching.common_mistake", teaching.commonMistake(), 500);
	}

	private static void requireText(String field, String value, int maxLength) {
		if (value == null || value.isBlank()) {
			throw new Attempts.Unusable(field + " must not be empty.");
		}
		requireLength(field, value, maxLength);
	}

	private static void requireLength(String field, String value, int maxLength) {
		if (value.length() > maxLength) {
			throw new Attempts.Unusable(field + " must not be longer than " + maxLength + " characters.");
		}
	}

}
