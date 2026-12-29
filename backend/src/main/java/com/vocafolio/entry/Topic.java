package com.vocafolio.entry;

import java.time.Instant;
import java.util.Collection;
import java.util.HashSet;
import java.util.Set;

import jakarta.persistence.Entity;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.Table;

@Entity
@Table(name = "topics")
class Topic extends Entry {

	private String title;

	private String description;

	@ManyToMany
	@JoinTable(name = "topic_labels", joinColumns = @JoinColumn(name = "topic_id"),
			inverseJoinColumns = @JoinColumn(name = "label_id"))
	private Set<Label> labels = new HashSet<>();

	protected Topic() {
	}

	Topic(Long notebookId, String title, String description, Level level, Collection<Label> labels, Instant now) {
		super(notebookId, now);
		change(title, description, level, labels, now);
	}

	/** The description is what a lesson about the topic is built from, so it cannot be empty. */
	final void change(String title, String description, Level level, Collection<Label> labels, Instant now) {
		if (description == null || description.isBlank()) {
			throw EntryErrors.missingDescription();
		}
		this.title = title.strip();
		this.description = description.strip();
		this.labels.retainAll(labels);
		this.labels.addAll(labels);
		change(level, now);
	}

	String getTitle() {
		return title;
	}

	String getDescription() {
		return description;
	}

	Set<Label> getLabels() {
		return labels;
	}

}
