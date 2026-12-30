package com.vocafolio.lesson;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import com.vocafolio.ai.Attempts;
import com.vocafolio.entry.EntryKind;
import com.vocafolio.lesson.LessonDraft.Group;
import com.vocafolio.lesson.LessonDraft.Slot;

import org.junit.jupiter.api.Test;

class DraftCheckTests {

	private static final Slot FIRST = new Slot(Group.ARRANGE, 0);

	@Test
	void alternativesAreOtherOrdersOfTheSameWords() {
		var draft = withFirst("Il gatto dorme.", List.of("il gatto  dorme", "Dorme il gatto.", "dorme il gatto", " ", "Il cane dorme."));

		assertThat(DraftCheck.tidied(draft, EntryKind.WORD, "gatto").arrange().getFirst().accepted())
			.containsExactly("Dorme il gatto.");
	}

	@Test
	void repeatedSentencesAreNamed() {
		assertThat(defects(withFirst("Write one 1!", List.of()), List.of(), false)).as("the later one is the copy")
			.containsOnlyKeys(new Slot(Group.WRITE, 0));
		assertThat(defects(withFirst("L’amica dorme.", List.of()), List.of("l'amica dorme"), false)).containsOnlyKeys(FIRST);
		// A sentence that is already approved stays, whichever comes first.
		var draft = withFirst("Write one 1!", List.of());
		assertThat(DraftCheck.defects(draft, List.of(FIRST), EntryKind.WORD, "one", List.of(), WordRange.of("A1"), false))
			.containsOnlyKeys(FIRST);
	}

	@Test
	void incompleteMaterialIsRefused() {
		assertRefused(new LessonDraft(null, List.of(), sentences("Arrange"), sentences("Write").subList(0, 4)));
		assertRefused(withFirst("Dorme.", List.of()));
		assertRefused(withFirst(null, List.of()));
		assertRefused(new LessonDraft(null, null, null, null));
		DraftCheck.requireComplete(withFirst("Il gatto dorme.", List.of()), LessonPart.EXERCISES.amount());
	}

	@Test
	void lengthFollowsTheLevelAndGrowsWithinEachPart() {
		var longer = withFirst("Il gatto nero dorme sempre sul divano rosso.", List.of());
		assertThat(longer.exercises().arrange().getLast().sentence()).startsWith("Il gatto nero");
		assertThat(DraftCheck.defects(longer, List.of(FIRST), EntryKind.WORD, "gatto", List.of(), WordRange.of("A1"), true))
			.as("a word too many is no reason to refuse")
			.isEmpty();
		assertThat(DraftCheck.defects(longer, longer.slots(), EntryKind.WORD, "gatto", List.of(), WordRange.of("C1"), true))
			.as("every other sentence is named")
			.hasSize(9);

		assertThat(WordRange.of("B2").lengths(5)).containsExactly(6, 7, 9, 10, 11);
		assertThat(WordRange.of("B2").lengths(1)).containsExactly(8);
		assertThat(WordRange.of("C1").admits("Il gatto dorme.")).isFalse();
		assertThat(WordRange.of("B1").around("one two three")).isEqualTo(new WordRange(6, 7));
		assertThat(WordRange.of("B1").around("1 2 3 4 5 6 7 8")).isEqualTo(new WordRange(7, 9));
	}

	@Test
	void tooManySentencesOfOneFormAreNamed() {
		var draft = new LessonDraft(null, List.of(),
				IntStream.range(0, 5).mapToObj(i -> sentence("Arrange one " + i, SentenceForm.QUESTION, List.of())).toList(),
				List.of());
		assertThat(defects(draft, List.of(), true)).containsOnlyKeys(new Slot(Group.ARRANGE, 3), new Slot(Group.ARRANGE, 4));
		assertThat(defects(draft, List.of(), false)).isEmpty();
	}

	@Test
	void newSentencesGoToTheirPlaces() {
		var teaching = new Teaching("overview", List.of(new Teaching.Pattern("form", "pattern")), "", "mistake");
		assertThat(teaching.explanations()).containsExactly("overview", "form: pattern", "mistake");

		var draft = new LessonDraft(teaching, List.of(), sentences("Arrange"), sentences("Write"));
		var changed = draft.withReplaced(List.of(new Slot(Group.ARRANGE, 3), new Slot(Group.WRITE, 1)),
				new LessonDraft(null, null, sentences("New").subList(0, 1), sentences("Other").subList(0, 1)));
		assertThat(changed.teaching()).isEqualTo(teaching);
		assertThat(changed.arrange().get(3).sentence()).isEqualTo("New one 1");
		assertThat(changed.write().get(1).sentence()).isEqualTo("Other one 1");
		assertThat(changed.write().get(2)).isEqualTo(draft.write().get(2));
	}

	private static Map<Slot, List<String>> defects(LessonDraft draft, List<String> previous, boolean all) {
		return DraftCheck.defects(draft, draft.slots(), EntryKind.WORD, "one", previous, WordRange.of("A1"), all);
	}

	private static void assertRefused(LessonDraft draft) {
		assertThatExceptionOfType(Attempts.Unusable.class)
			.isThrownBy(() -> DraftCheck.requireComplete(draft, LessonPart.EXERCISES.amount()));
	}

	private static LessonDraft withFirst(String sentence, List<String> accepted) {
		List<DraftSentence> arrange = new ArrayList<>(sentences("Arrange"));
		arrange.set(0, sentence(sentence, SentenceForm.STATEMENT, accepted));
		return new LessonDraft(null, List.of(), arrange, sentences("Write"));
	}

	private static List<DraftSentence> sentences(String name) {
		return IntStream.rangeClosed(1, 5)
			.mapToObj(i -> sentence(name + " one " + i, SentenceForm.values()[i], List.of()))
			.toList();
	}

	private static DraftSentence sentence(String sentence, SentenceForm form, List<String> accepted) {
		return new DraftSentence("", form, sentence, "çeviri", null, List.of(), accepted);
	}

}
