package com.vocafolio.entry;

import java.time.LocalDate;
import java.util.List;

/** Only what a row of the word list shows. */
record WordListItem(Long id, String term, LexicalKind lexicalKind, String primaryMeaning, String phonetic,
		String phoneticNative, PartOfSpeech partOfSpeech, Level level, LearningStatus learningStatus,
		LocalDate nextReviewDate, List<LabelResponse> labels) {
}
