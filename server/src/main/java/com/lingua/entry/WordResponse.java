package com.lingua.entry;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

record WordResponse(Long id, UUID uid, Long version, String term, LexicalKind lexicalKind, String phonetic,
		String phoneticNative, String pronunciationNoteNative, PartOfSpeech partOfSpeech, Level level,
		String definitionTarget, String exampleSentence, String exampleTranslation, String synonyms, String antonyms,
		String wordFamily, Map<String, String> meanings, List<LabelResponse> labels, LearningStatus learningStatus,
		int reviewStage, LocalDate nextReviewDate, Instant learnedAt, Instant createdAt, Instant updatedAt) {

	private static final Comparator<Label> LABEL_ORDER = Comparator.comparingInt(Label::getPosition)
		.thenComparing(Label::getId);

	static WordResponse of(Word word) {
		return new WordResponse(word.getId(), word.getUid(), word.getVersion(), word.getTerm(), word.getLexicalKind(),
				word.getPhonetic(), word.getPhoneticNative(), word.getPronunciationNoteNative(),
				word.getPartOfSpeech(), word.getLevel(), word.getDefinitionTarget(), word.getExampleSentence(),
				word.getExampleTranslation(), word.getSynonyms(), word.getAntonyms(), word.getWordFamily(),
				new TreeMap<>(word.getMeanings()),
				word.getLabels().stream().sorted(LABEL_ORDER).map(LabelResponse::of).toList(),
				word.getLearningStatus(), word.getReviewStage(), word.getNextReviewDate(), word.getLearnedAt(),
				word.getCreatedAt(), word.getUpdatedAt());
	}

}
