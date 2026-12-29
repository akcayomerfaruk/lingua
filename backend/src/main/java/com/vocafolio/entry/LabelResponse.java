package com.vocafolio.entry;

import java.util.Collection;
import java.util.Comparator;
import java.util.List;

record LabelResponse(Long id, LabelScope scope, String name, String color) {

	private static final Comparator<Label> ORDER = Comparator.comparingInt(Label::getPosition)
		.thenComparing(Label::getId);

	static LabelResponse of(Label label) {
		return new LabelResponse(label.getId(), label.getScope(), label.getName(), label.getColor());
	}

	/** An entry's labels in the order the user gave them. */
	static List<LabelResponse> ordered(Collection<Label> labels) {
		return labels.stream().sorted(ORDER).map(LabelResponse::of).toList();
	}

}
