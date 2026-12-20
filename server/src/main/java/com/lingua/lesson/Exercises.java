package com.lingua.lesson;

import java.util.List;
import java.util.stream.Stream;

/** The questions of one attempt: first put words in order, then write whole sentences. */
record Exercises(List<Exercise> arrange, List<Exercise> write) {

	List<String> sentences() {
		return Stream.concat(arrange.stream(), write.stream()).map(Exercise::sentence).toList();
	}

}
