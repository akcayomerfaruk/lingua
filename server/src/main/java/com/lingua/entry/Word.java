package com.lingua.entry;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "words")
class Word {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	private UUID uid;

	private Long notebookId;

	private String term;

	@Enumerated(EnumType.STRING)
	private LexicalKind lexicalKind;

	private String phonetic;

	private String phoneticNative;

	private String pronunciationNoteNative;

	@Enumerated(EnumType.STRING)
	private PartOfSpeech partOfSpeech;

	@Enumerated(EnumType.STRING)
	private Level level;

	private String definitionTarget;

	private String exampleSentence;

	private String exampleTranslation;

	private String synonyms;

	private String antonyms;

	private String wordFamily;

	/** Language code to meaning. */
	@ElementCollection
	@CollectionTable(name = "word_meanings", joinColumns = @JoinColumn(name = "word_id"))
	@MapKeyColumn(name = "language_code")
	@Column(name = "value")
	private Map<String, String> meanings = new HashMap<>();

	@ManyToMany
	@JoinTable(name = "word_labels", joinColumns = @JoinColumn(name = "word_id"),
			inverseJoinColumns = @JoinColumn(name = "label_id"))
	private Set<Label> labels = new HashSet<>();

	@Enumerated(EnumType.STRING)
	private LearningStatus learningStatus = LearningStatus.NEW;

	private int reviewStage;

	private LocalDate nextReviewDate;

	private Instant learnedAt;

	private Instant createdAt;

	private Instant updatedAt;

	@Version
	private Long version;

	protected Word() {
	}

	Word(Long notebookId, WordRequest request, Map<String, String> meanings, Collection<Label> labels, Instant now) {
		this.uid = UUID.randomUUID();
		this.notebookId = notebookId;
		this.createdAt = now;
		change(request, meanings, labels, now);
	}

	final void change(WordRequest request, Map<String, String> meanings, Collection<Label> labels, Instant now) {
		this.term = request.term().strip();
		this.lexicalKind = request.lexicalKind();
		this.phonetic = textOrNull(request.phonetic());
		this.phoneticNative = textOrNull(request.phoneticNative());
		this.pronunciationNoteNative = textOrNull(request.pronunciationNoteNative());
		this.partOfSpeech = request.partOfSpeech();
		this.level = request.level();
		this.definitionTarget = textOrNull(request.definitionTarget());
		this.exampleSentence = textOrNull(request.exampleSentence());
		this.exampleTranslation = textOrNull(request.exampleTranslation());
		this.synonyms = textOrNull(request.synonyms());
		this.antonyms = textOrNull(request.antonyms());
		this.wordFamily = textOrNull(request.wordFamily());
		this.meanings.keySet().retainAll(meanings.keySet());
		this.meanings.putAll(meanings);
		this.labels.retainAll(labels);
		this.labels.addAll(labels);
		this.updatedAt = now;
	}

	/** Starts over. The time it was first learned stays, because statistics count it. */
	void restart(LearningStatus status, Instant now) {
		this.learningStatus = status;
		this.reviewStage = 0;
		this.nextReviewDate = null;
		this.updatedAt = now;
	}

	private static String textOrNull(String value) {
		return value == null || value.isBlank() ? null : value.strip();
	}

	Long getId() {
		return id;
	}

	UUID getUid() {
		return uid;
	}

	String getTerm() {
		return term;
	}

	LexicalKind getLexicalKind() {
		return lexicalKind;
	}

	String getPhonetic() {
		return phonetic;
	}

	String getPhoneticNative() {
		return phoneticNative;
	}

	String getPronunciationNoteNative() {
		return pronunciationNoteNative;
	}

	PartOfSpeech getPartOfSpeech() {
		return partOfSpeech;
	}

	Level getLevel() {
		return level;
	}

	String getDefinitionTarget() {
		return definitionTarget;
	}

	String getExampleSentence() {
		return exampleSentence;
	}

	String getExampleTranslation() {
		return exampleTranslation;
	}

	String getSynonyms() {
		return synonyms;
	}

	String getAntonyms() {
		return antonyms;
	}

	String getWordFamily() {
		return wordFamily;
	}

	Map<String, String> getMeanings() {
		return meanings;
	}

	Set<Label> getLabels() {
		return labels;
	}

	LearningStatus getLearningStatus() {
		return learningStatus;
	}

	int getReviewStage() {
		return reviewStage;
	}

	LocalDate getNextReviewDate() {
		return nextReviewDate;
	}

	Instant getLearnedAt() {
		return learnedAt;
	}

	Instant getCreatedAt() {
		return createdAt;
	}

	Instant getUpdatedAt() {
		return updatedAt;
	}

	Long getVersion() {
		return version;
	}

}
