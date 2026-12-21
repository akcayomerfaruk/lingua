package com.lingua.transfer;

import java.util.List;

/**
 * @param replacedNotebooks notebooks of the account that were deleted first
 * @param practiceRecords finished readings counted as practice
 * @param skippedStudies study events that are neither about a word or topic nor a finished reading
 * @param readings readings with their questions
 * @param skippedLessons old lesson id and the reason
 * @param wordsWithoutMeaning words no lesson can be opened for until a native meaning is added
 */
record TransferReport(int replacedNotebooks, int notebooks, int labels, int words, int meanings, int topics,
		int studyRecords, int practiceRecords, int skippedStudies, int lessons, List<String> skippedLessons,
		int readings, List<String> wordsWithoutMeaning) {

	@Override
	public String toString() {
		return """
				Replaced notebooks: %d
				Notebooks: %d, labels: %d
				Words: %d, meanings: %d, topics: %d
				Study records: %d, practice records: %d (not transferred: %d)
				Lessons: %d, not transferred: %d
				  %s
				Readings: %d
				Words without a native meaning: %d
				  %s""".formatted(replacedNotebooks, notebooks, labels, words, meanings, topics, studyRecords,
				practiceRecords, skippedStudies, lessons, skippedLessons.size(), String.join("\n  ", skippedLessons),
				readings, wordsWithoutMeaning.size(), String.join("\n  ", wordsWithoutMeaning));
	}

}
