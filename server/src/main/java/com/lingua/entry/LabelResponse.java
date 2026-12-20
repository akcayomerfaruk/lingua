package com.lingua.entry;

record LabelResponse(Long id, LabelScope scope, String name, String color) {

	static LabelResponse of(Label label) {
		return new LabelResponse(label.getId(), label.getScope(), label.getName(), label.getColor());
	}

}
