package com.lingua.transfer;

import java.util.List;

/**
 * @param replacedNotebooks notebooks of the account that were deleted first
 * @param practiceRecords finished readings, writings and chats counted as practice
 * @param skippedStudies practice in areas this version does not have yet
 * @param readings readings with their questions
 * @param sessions writings and chats of the history
 * @param skippedSessions sessions of other areas, and unfinished ones
 * @param skippedLessons old lesson id and the reason
 * @param wordsWithoutMeaning words no lesson can be opened for until a native meaning is added
 */
record TransferReport(int replacedNotebooks, int notebooks, int labels, int words, int meanings, int topics,
		int studyRecords, int practiceRecords, int skippedStudies, int lessons, List<String> skippedLessons,
		int readings, int sessions, int skippedSessions, List<String> wordsWithoutMeaning) {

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
				Writings and chats: %d, other practice sessions (not transferred): %d
				Words without a native meaning: %d
				  %s""".formatted(replacedNotebooks, notebooks, labels, words, meanings, topics, studyRecords,
				practiceRecords, skippedStudies, lessons, skippedLessons.size(), String.join("\n  ", skippedLessons),
				readings, sessions, skippedSessions, wordsWithoutMeaning.size(), String.join("\n  ", wordsWithoutMeaning));
	}

}
