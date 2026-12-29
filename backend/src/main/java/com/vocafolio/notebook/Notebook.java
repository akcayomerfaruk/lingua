package com.vocafolio.notebook;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

/** One learning setup of one user. Languages and cover never change after creation. */
@Entity
@Table(name = "notebooks")
class Notebook {

	static final String LANGUAGES_CONSTRAINT = "notebooks_languages_key";

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	private Long userId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "target_language")
	private Language targetLanguage;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "native_language")
	private Language nativeLanguage;

	@ManyToMany
	@JoinTable(name = "notebook_helper_languages", joinColumns = @JoinColumn(name = "notebook_id"),
			inverseJoinColumns = @JoinColumn(name = "language_code"))
	@OrderColumn(name = "position")
	private List<Language> helperLanguages = new ArrayList<>();

	private String helperKey;

	@Enumerated(EnumType.STRING)
	private CoverColor color;

	private int position;

	private Instant createdAt;

	private Instant deleteAfter;

	protected Notebook() {
	}

	Notebook(Long userId, Language targetLanguage, Language nativeLanguage, List<Language> helperLanguages,
			CoverColor color, int position, Instant createdAt) {
		this.userId = userId;
		this.targetLanguage = targetLanguage;
		this.nativeLanguage = nativeLanguage;
		this.helperLanguages.addAll(helperLanguages);
		this.helperKey = helperKey(helperLanguages);
		this.color = color;
		this.position = position;
		this.createdAt = createdAt;
	}

	/** Two notebooks with the same helpers in a different order count as the same setup. */
	static String helperKey(List<Language> helpers) {
		return helpers.stream().map(Language::getCode).sorted().collect(Collectors.joining(","));
	}

	void moveTo(int position) {
		this.position = position;
	}

	Long getId() {
		return id;
	}

	Language getTargetLanguage() {
		return targetLanguage;
	}

	Language getNativeLanguage() {
		return nativeLanguage;
	}

	List<Language> getHelperLanguages() {
		return helperLanguages;
	}

	CoverColor getColor() {
		return color;
	}

	Instant getCreatedAt() {
		return createdAt;
	}

	Instant getDeleteAfter() {
		return deleteAfter;
	}

}
