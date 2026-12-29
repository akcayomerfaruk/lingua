package com.vocafolio.entry;

import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.Table;

@Entity
@Table(name = "words")
class Word extends Entry {

	private String term;

	@Enumerated(EnumType.STRING)
	private LexicalKind lexicalKind;

	private String phonetic;

	private String phoneticNative;

	private String pronunciationNoteNative;

	@Enumerated(EnumType.STRING)
	private PartOfSpeech partOfSpeech;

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

	protected Word() {
	}

	Word(Long notebookId, WordRequest request, Map<String, String> meanings, Collection<Label> labels, Instant now) {
		super(notebookId, now);
		change(request, meanings, labels, now);
	}

	final void change(WordRequest request, Map<String, String> meanings, Collection<Label> labels, Instant now) {
		this.term = request.term().strip();
		this.lexicalKind = request.lexicalKind();
		this.phonetic = textOrNull(request.phonetic());
		this.phoneticNative = textOrNull(request.phoneticNative());
		this.pronunciationNoteNative = textOrNull(request.pronunciationNoteNative());
		this.partOfSpeech = request.partOfSpeech();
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
		change(request.level(), now);
	}

	static String textOrNull(String value) {
		return value == null || value.isBlank() ? null : value.strip();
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

}
