package com.vocafolio.lesson;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.function.UnaryOperator;
import java.util.stream.IntStream;
import java.util.stream.Stream;

/** Material as the AI returns it. Parts that were not asked for are null or empty. */
record LessonDraft(Teaching teaching, List<DraftSentence> examples, List<DraftSentence> arrange,
		List<DraftSentence> write) {

	enum Group {

		EXAMPLES, ARRANGE, WRITE

	}

	/** The place of one sentence in the draft. */
	record Slot(Group group, int index) {
	}

	LessonDraft {
		examples = examples == null ? List.of() : List.copyOf(examples);
		arrange = arrange == null ? List.of() : List.copyOf(arrange);
		write = write == null ? List.of() : List.copyOf(write);
	}

	List<DraftSentence> group(Group group) {
		return switch (group) {
			case EXAMPLES -> examples;
			case ARRANGE -> arrange;
			case WRITE -> write;
		};
	}

	List<Slot> slots() {
		return Stream.of(Group.values())
			.flatMap(group -> IntStream.range(0, group(group).size()).mapToObj(i -> new Slot(group, i)))
			.toList();
	}

	DraftSentence get(Slot slot) {
		return group(slot.group()).get(slot.index());
	}

	LessonDraft with(Slot slot, UnaryOperator<DraftSentence> change) {
		Map<Group, List<DraftSentence>> groups = groups();
		groups.get(slot.group()).set(slot.index(), change.apply(get(slot)));
		return new LessonDraft(teaching, groups.get(Group.EXAMPLES), groups.get(Group.ARRANGE), groups.get(Group.WRITE));
	}

	LessonDraft withTeaching(Teaching teaching) {
		return new LessonDraft(teaching, examples, arrange, write);
	}

	/** Puts new sentences into {@code slots}, group by group in their order, and new teaching if there is any. */
	LessonDraft withReplaced(Collection<Slot> slots, LessonDraft replacement) {
		Map<Group, Iterator<DraftSentence>> next = new EnumMap<>(Group.class);
		replacement.groups().forEach((group, sentences) -> next.put(group, sentences.iterator()));
		LessonDraft changed = replacement.teaching() == null ? this : withTeaching(replacement.teaching());
		for (Slot slot : slots) {
			changed = changed.with(slot, old -> next.get(slot.group()).next());
		}
		return changed;
	}

	private Map<Group, List<DraftSentence>> groups() {
		Map<Group, List<DraftSentence>> groups = new EnumMap<>(Group.class);
		for (Group group : Group.values()) {
			groups.put(group, new ArrayList<>(group(group)));
		}
		return groups;
	}

	List<Example> finishedExamples() {
		return examples.stream().map(DraftSentence::example).toList();
	}

	/** The exercises of each part from short to long. */
	Exercises exercises() {
		return new Exercises(sorted(arrange), sorted(write));
	}

	private static List<Exercise> sorted(List<DraftSentence> sentences) {
		return sentences.stream()
			.map(DraftSentence::exercise)
			.sorted(Comparator.comparingInt(exercise -> Sentences.tokens(exercise.sentence()).size()))
			.toList();
	}

}
