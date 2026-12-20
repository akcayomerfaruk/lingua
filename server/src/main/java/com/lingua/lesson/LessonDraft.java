package com.lingua.lesson;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/** Material as the AI returns it. With exercises only, teaching is null and examples are empty. */
record LessonDraft(Teaching teaching, List<Example> examples, List<Exercise> arrange, List<Exercise> write) {

	LessonDraft {
		examples = examples == null ? List.of() : List.copyOf(examples);
		arrange = arrange == null ? List.of() : List.copyOf(arrange);
		write = write == null ? List.of() : List.copyOf(write);
	}

	Exercises exercises() {
		return new Exercises(arrange, write);
	}

	/** Every filled native-language text, always in the same order. */
	List<String> nativeTexts() {
		List<String> texts = new ArrayList<>();
		if (teaching != null) {
			texts.add(teaching.overview());
			teaching.patterns().forEach(pattern -> texts.add(pattern.explanation()));
			if (!teaching.usageNote().isBlank()) {
				texts.add(teaching.usageNote());
			}
			if (!teaching.commonMistake().isBlank()) {
				texts.add(teaching.commonMistake());
			}
		}
		examples.forEach(example -> texts.add(example.translation()));
		arrange.forEach(exercise -> texts.add(exercise.translation()));
		write.forEach(exercise -> texts.add(exercise.translation()));
		return texts;
	}

	/** Puts back corrected texts, in the order {@link #nativeTexts()} gave them. */
	LessonDraft withNativeTexts(List<String> corrected) {
		Iterator<String> next = corrected.iterator();
		Teaching newTeaching = teaching == null ? null
				: new Teaching(next.next(),
						teaching.patterns()
							.stream()
							.map(pattern -> new Teaching.Pattern(pattern.form(), next.next()))
							.toList(),
						teaching.usageNote().isBlank() ? "" : next.next(),
						teaching.commonMistake().isBlank() ? "" : next.next());
		return new LessonDraft(newTeaching,
				examples.stream()
					.map(example -> new Example(example.sentence(), next.next(), example.collocation()))
					.toList(),
				translated(arrange, next), translated(write, next));
	}

	private static List<Exercise> translated(List<Exercise> exercises, Iterator<String> next) {
		return exercises.stream()
			.map(exercise -> new Exercise(exercise.sentence(), next.next(), exercise.accepted()))
			.toList();
	}

}
