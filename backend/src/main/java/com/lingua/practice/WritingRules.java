package com.lingua.practice;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import com.lingua.ai.Attempts;
import com.lingua.common.WordCount;
import com.lingua.practice.PracticeState.Assignment;
import com.lingua.practice.PracticeState.Correction;
import com.lingua.practice.PracticeState.Feedback;
import com.lingua.practice.PracticeState.Measurement;
import com.lingua.practice.PracticeState.Requirement;

/** Checks what the AI says about a writing. The task's status and the length never come from the AI. */
final class WritingRules {

	private static final int MIN_WORDS = 10;

	private static final int MAX_WORDS = 2000;

	private WritingRules() {
	}

	static Assignment checked(Assignment task) {
		if (blank(task.title()) || blank(task.prompt()) || blank(task.audience()) || blank(task.purpose())
				|| !filled(task.guidingQuestions(), 2, 3) || !filled(task.requirements(), 1, 8)
				|| new HashSet<>(task.requirements()).size() != task.requirements().size()
				|| !task.requirements().contains(task.lengthRequirement()) || task.minWords() == null
				|| task.maxWords() == null || task.minWords() < MIN_WORDS || task.maxWords() > MAX_WORDS
				|| task.minWords() > task.maxWords()) {
			throw new Attempts.Unusable();
		}
		return task;
	}

	/**
	 * Accepts an assessment only if it judges exactly the task's requirements and every quote is in
	 * the text. Measures the length itself.
	 * @param assignment null when the learner writes freely
	 */
	static Feedback checked(PracticeDrafts.WritingFeedback draft, String text, Assignment assignment) {
		if (blank(draft.summary())) {
			throw new Attempts.Unusable();
		}
		List<Requirement> requirements = assignment == null ? List.of()
				: requirements(draft.requirements(), text, assignment);
		List<Correction> corrections = present(draft.corrections());
		for (Correction correction : corrections) {
			if (!quoted(correction.quote(), text) || blank(correction.suggestion()) || blank(correction.explanation())
					|| !Set.of("error", "style").contains(Objects.toString(correction.kind(), ""))) {
				throw new Attempts.Unusable();
			}
		}
		boolean preserved = "preserved".equals(draft.revisionFaithful());
		String revision = preserved && draft.revision() != null ? draft.revision().strip() : "";
		return new Feedback(null, draft.summary().strip(), texts(draft.strengths(), 5), texts(draft.improvements(), 3),
				revision, requirements, corrections, assignment == null ? null : status(requirements),
				WordCount.of(text), true, false, !preserved, null, null, null, null, null);
	}

	private static List<Requirement> requirements(List<Requirement> rows, String text, Assignment assignment) {
		Map<String, Requirement> judged = new HashMap<>();
		for (Requirement row : present(rows)) {
			if (row.requirement() == null || judged.put(row.requirement().strip(), row) != null) {
				throw new Attempts.Unusable();
			}
		}
		if (judged.size() != assignment.requirements().size()) {
			throw new Attempts.Unusable();
		}
		List<Requirement> checked = new ArrayList<>();
		for (String requirement : assignment.requirements()) {
			Requirement row = judged.get(requirement.strip());
			if (row == null) {
				throw new Attempts.Unusable();
			}
			if (requirement.equals(assignment.lengthRequirement())) {
				int count = WordCount.of(text);
				boolean fits = count >= assignment.minWords() && count <= assignment.maxWords();
				checked.add(new Requirement(requirement, fits ? Requirement.MET : Requirement.MISSING, "", "", null,
						new Measurement(count, assignment.minWords(), assignment.maxWords())));
				continue;
			}
			checked.add(quotedRow(row, requirement, text));
		}
		return List.copyOf(checked);
	}

	/** A requirement counts as met only with a quote; any quote must be in the text. */
	private static Requirement quotedRow(Requirement row, String requirement, String text) {
		String status = Objects.toString(row.status(), "");
		String evidence = row.evidence() == null ? "" : row.evidence().strip();
		if (!Set.of(Requirement.MET, Requirement.MISSING, Requirement.UNCERTAIN).contains(status)
				|| blank(row.explanation()) || (Requirement.MET.equals(status) && evidence.isEmpty())
				|| !text.contains(evidence)) {
			throw new Attempts.Unusable();
		}
		return new Requirement(requirement, status, evidence, row.explanation().strip(), null, null);
	}

	private static String status(List<Requirement> requirements) {
		List<String> found = requirements.stream().map(Requirement::status).toList();
		return found.contains(Requirement.MISSING) ? "incomplete"
				: found.contains(Requirement.UNCERTAIN) ? "uncertain" : "complete";
	}

	static boolean quoted(String quote, String text) {
		return !blank(quote) && text.contains(quote);
	}

	static boolean blank(String value) {
		return value == null || value.isBlank();
	}

	/** At most {@code max} of the texts, without empty ones. */
	static List<String> texts(List<String> values, int max) {
		return present(values).stream().filter(value -> !value.isBlank()).map(String::strip).limit(max).toList();
	}

	static <T> List<T> present(List<T> values) {
		return values == null ? List.of() : values.stream().filter(Objects::nonNull).toList();
	}

	private static boolean filled(List<String> values, int min, int max) {
		return values != null && values.size() >= min && values.size() <= max
				&& values.stream().noneMatch(WritingRules::blank);
	}

}
