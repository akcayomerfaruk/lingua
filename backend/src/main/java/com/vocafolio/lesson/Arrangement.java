package com.vocafolio.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;
import java.util.stream.Stream;

/**
 * An order of the given words, compared with the right sentence that begins most like it.
 * @param right the positions of the words that stand right, from the beginning up to the first mistake
 * @param next the position of the word that comes after them; null if the sentence is complete
 */
record Arrangement(List<Integer> right, Integer next) {

	/** @param order positions in {@code tokens}, not necessarily all of them */
	static Arrangement of(Exercise exercise, List<String> tokens, List<Integer> order) {
		List<String> words = tokens.stream().map(Sentences::word).toList();
		List<String> target = List.of();
		int length = -1;
		List<List<String>> sentences = Stream.concat(Stream.of(exercise.sentence()), exercise.accepted().stream())
			.map(Sentences::tokens)
			.toList();
		for (List<String> candidate : sentences) {
			int common = commonBeginning(candidate, words, order);
			if (common > length && usesSameWords(candidate, words)) {
				target = candidate;
				length = common;
			}
		}
		List<Integer> right = List.copyOf(order.subList(0, length));
		return new Arrangement(right, length == tokens.size() ? null : position(target.get(length), tokens, right));
	}

	List<Integer> withNext() {
		List<Integer> longer = new ArrayList<>(right);
		longer.add(next);
		return List.copyOf(longer);
	}

	private static int commonBeginning(List<String> sentence, List<String> words, List<Integer> order) {
		int length = 0;
		while (length < Math.min(sentence.size(), order.size())
				&& Sentences.word(sentence.get(length)).equals(words.get(order.get(length)))) {
			length++;
		}
		return length;
	}

	private static boolean usesSameWords(List<String> sentence, List<String> words) {
		return sentence.stream().map(Sentences::word).sorted().toList().equals(words.stream().sorted().toList());
	}

	/** A free tile with this word, if possible one that is written the same way. */
	private static Integer position(String token, List<String> tokens, List<Integer> used) {
		List<Integer> free = IntStream.range(0, tokens.size())
			.boxed()
			.filter(i -> !used.contains(i) && Sentences.word(tokens.get(i)).equals(Sentences.word(token)))
			.toList();
		return free.stream().filter(i -> tokens.get(i).equals(token)).findFirst().orElseGet(free::getFirst);
	}

}
