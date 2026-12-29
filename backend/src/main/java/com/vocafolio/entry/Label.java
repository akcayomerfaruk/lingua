package com.vocafolio.entry;

import java.time.Instant;
import java.util.Locale;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "labels")
class Label {

	static final String NAME_CONSTRAINT = "labels_name_key";

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	private Long notebookId;

	@Enumerated(EnumType.STRING)
	private LabelScope scope;

	private String name;

	private String color;

	private int position;

	private Instant createdAt;

	protected Label() {
	}

	Label(Long notebookId, LabelScope scope, String name, String color, int position, Instant createdAt) {
		this.notebookId = notebookId;
		this.scope = scope;
		this.position = position;
		this.createdAt = createdAt;
		change(name, color);
	}

	final void change(String name, String color) {
		this.name = name.strip();
		this.color = color == null ? null : color.toLowerCase(Locale.ROOT);
	}

	void moveTo(int position) {
		this.position = position;
	}

	Long getId() {
		return id;
	}

	LabelScope getScope() {
		return scope;
	}

	String getName() {
		return name;
	}

	String getColor() {
		return color;
	}

	int getPosition() {
		return position;
	}

}
