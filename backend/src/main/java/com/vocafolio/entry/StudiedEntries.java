package com.vocafolio.entry;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.vocafolio.common.error.ApiException;
import com.vocafolio.notebook.NotebookInfo;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** Chooses the words and topics a practice should use: the learner's choice, random ones or none. */
@Component
public class StudiedEntries {

	private static final int MAX_WORDS = 20;

	private static final int MAX_TOPICS = 5;

	/**
	 * {@code source} free uses no entries; notebook takes random ones unless a selection says
	 * otherwise; selected uses the given ids. A selection is auto, manual, none or null.
	 */
	public record Choice(String source, String wordSelection, String topicSelection, List<Long> wordIds,
			List<Long> topicIds) {
	}

	public record Picked(List<NotebookEntries.PracticeWord> words, List<NotebookEntries.PracticeTopic> topics) {

		/** The most common level among the words, A2 without any. */
		public String commonLevel() {
			Map<String, Long> counts = words.stream()
				.map(NotebookEntries.PracticeWord::level)
				.filter(Objects::nonNull)
				.collect(Collectors.groupingBy(Function.identity(), LinkedHashMap::new, Collectors.counting()));
			return counts.entrySet().stream().max(Map.Entry.comparingByValue()).map(Map.Entry::getKey).orElse("A2");
		}

	}

	private final NotebookEntries entries;

	StudiedEntries(NotebookEntries entries) {
		this.entries = entries;
	}

	/** Fails with 400 {@code invalid_selection} if a chosen entry is not a studied one of this notebook. */
	public Picked pick(NotebookInfo notebook, Choice choice) {
		if (choice.source() == null || "free".equals(choice.source())) {
			return new Picked(List.of(), List.of());
		}
		String fallback = "selected".equals(choice.source()) ? "manual" : "auto";
		return new Picked(
				pick(choice.wordSelection(), fallback, choice.wordIds(),
						ids -> entries.studiedWords(notebook, ids, MAX_WORDS), NotebookEntries.PracticeWord::id),
				pick(choice.topicSelection(), fallback, choice.topicIds(),
						ids -> entries.studiedTopics(notebook, ids, MAX_TOPICS), NotebookEntries.PracticeTopic::id));
	}

	private static <T> List<T> pick(String selection, String fallback, List<Long> ids,
			Function<List<Long>, List<T>> load, Function<T, Long> id) {
		String mode = selection == null ? fallback : selection;
		if ("none".equals(mode)) {
			return List.of();
		}
		if (!"manual".equals(mode)) {
			return load.apply(null);
		}
		Set<Long> wanted = new HashSet<>(ids == null ? List.of() : ids);
		List<T> found = wanted.isEmpty() ? List.of() : load.apply(List.copyOf(wanted));
		if (!found.stream().map(id).collect(Collectors.toSet()).equals(wanted)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "invalid_selection", "A chosen entry cannot be used");
		}
		return found;
	}

}
