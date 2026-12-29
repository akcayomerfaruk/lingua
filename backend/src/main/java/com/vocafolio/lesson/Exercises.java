package com.vocafolio.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

/** The questions of one attempt: first put words in order, then write whole sentences. */
record Exercises(List<Exercise> arrange, List<Exercise> write) {

	Exercise get(Stage stage, int index) {
		return (stage == Stage.ARRANGE ? arrange : write).get(index);
	}

	Exercises replace(Stage stage, int index, Exercise exercise) {
		List<Exercise> changed = new ArrayList<>(stage == Stage.ARRANGE ? arrange : write);
		changed.set(index, exercise);
		return stage == Stage.ARRANGE ? new Exercises(List.copyOf(changed), write)
				: new Exercises(arrange, List.copyOf(changed));
	}

	List<String> sentences() {
		return Stream.concat(arrange.stream(), write.stream()).map(Exercise::sentence).toList();
	}

}
