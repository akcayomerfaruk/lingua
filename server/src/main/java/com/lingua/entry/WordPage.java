package com.lingua.entry;

import java.time.LocalDate;
import java.util.List;

record WordPage(List<Item> items, int page, int pageSize, long total, int totalPages) {

	/** Only what a list row shows. */
	record Item(Long id, String term, LexicalKind lexicalKind, String primaryMeaning, String phonetic,
			String phoneticNative, PartOfSpeech partOfSpeech, Level level, LearningStatus learningStatus,
			LocalDate nextReviewDate, List<LabelResponse> labels) {
	}

}
