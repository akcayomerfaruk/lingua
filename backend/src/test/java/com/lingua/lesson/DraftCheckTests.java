package com.lingua.lesson;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

class DraftCheckTests {

	@Test
	void alternativesKeepOnlyOtherAnswers() {
		var draft = withFirstExercise("Il gatto dorme.", List.of("il gatto  dorme", "Dorme il gatto.", "dorme il gatto", " "));

		assertThat(check(draft, List.of()).arrange().getFirst().accepted()).containsExactly("Dorme il gatto.");
	}

	@Test
	void repeatedSentencesAreRejected() {
		assertRejected(withFirstExercise("Write one 1!", List.of()), List.of(), "write[0].sentence repeats arrange[0]");
		assertRejected(withFirstExercise("L’amica dorme.", List.of()), List.of("l'amica dorme"), "previous_sentences");
	}

	@Test
	void countsLengthsAndEmptyTextsAreChecked() {
		assertRejected(new LessonDraft(null, List.of(), exercises("Arrange"), exercises("Write").subList(0, 4)),
				List.of(), "write must have exactly 5");
		assertRejected(withFirstExercise("Dorme.", List.of()), List.of(), "4 to 7 words");
		assertRejected(withFirstExercise(null, List.of()), List.of(), "must not be empty");
		assertThatExceptionOfType(RejectedDraftException.class)
			.isThrownBy(() -> DraftCheck.check(new LessonDraft(null, null, null, null), LessonPart.LESSON, List.of(),
					WordRange.of(null)));
	}

	@Test
	void lengthFollowsTheLevelAndGrowsWithinEachPart() {
		var longer = withFirstExercise("Il gatto nero dorme sempre sul divano rosso.", List.of());
		assertThat(check(longer, List.of()).arrange().getLast().sentence()).as("a word too many is no reason to refuse")
			.startsWith("Il gatto nero");
		assertRejected(withFirstExercise("a b c d e f g h i j k", List.of()), List.of(), "4 to 7 words");

		assertThat(WordRange.of("C1").admits("Il gatto dorme.")).isFalse();
		assertThat(WordRange.of("B1").around("one two three")).isEqualTo(new WordRange(6, 7));
		assertThat(WordRange.of("B1").around("1 2 3 4 5 6 7 8")).isEqualTo(new WordRange(7, 9));
	}

	@Test
	void correctedTextsGoBackToTheirPlaces() {
		var draft = new LessonDraft(
				new Teaching("overview", List.of(new Teaching.Pattern("form", "pattern")), "", "mistake"),
				List.of(new Example("s", "example", "c")), exercises("Arrange"), exercises("Write"));
		var upper = draft.nativeTexts().stream().map(text -> text.toUpperCase(Locale.ROOT)).toList();

		var corrected = draft.withNativeTexts(upper);

		assertThat(corrected.nativeTexts()).isEqualTo(upper).startsWith("OVERVIEW", "PATTERN", "MISTAKE", "EXAMPLE");
		assertThat(corrected.teaching().usageNote()).isEmpty();
		assertThat(corrected.exercises().sentences()).isEqualTo(draft.exercises().sentences());
	}

	private static LessonDraft check(LessonDraft draft, List<String> previous) {
		return DraftCheck.check(draft, LessonPart.EXERCISES, previous, WordRange.of("A1"));
	}

	private static void assertRejected(LessonDraft draft, List<String> previous, String problem) {
		assertThatExceptionOfType(RejectedDraftException.class).isThrownBy(() -> check(draft, previous))
			.satisfies(ex -> assertThat(ex.getProblems()).singleElement().asString().contains(problem));
	}

	private static LessonDraft withFirstExercise(String sentence, List<String> accepted) {
		List<Exercise> arrange = new ArrayList<>(exercises("Arrange"));
		arrange.set(0, new Exercise(sentence, "çeviri", accepted));
		return new LessonDraft(null, List.of(), arrange, exercises("Write"));
	}

	private static List<Exercise> exercises(String name) {
		return IntStream.rangeClosed(1, 5)
			.mapToObj(i -> new Exercise(name + " one " + i, "çeviri " + i, List.of()))
			.toList();
	}

}
