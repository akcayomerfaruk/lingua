package com.lingua.transfer;

import java.util.List;

/**
 * @param replacedNotebooks notebooks of the account that were deleted first
 * @param practiceRecords finished practice outside words and topics
 * @param skippedStudies practice in areas this version does not have yet
 * @param readings readings with their questions
 * @param listenings listenings with their audio
 * @param sessions writings, chats, shadowings and pronunciations of the history
 * @param recordings the learner's recordings in pronunciations
 * @param skippedSessions live conversations, and practice that was never ready or finished
 * @param skippedLessons old lesson id and the reason
 * @param wordsWithoutMeaning words no lesson can be opened for until a native meaning is added
 */
record TransferReport(int replacedNotebooks, int notebooks, int labels, int words, int meanings, int topics,
		int studyRecords, int practiceRecords, int skippedStudies, int lessons, List<String> skippedLessons,
		int readings, int listenings, int sessions, int recordings, int skippedSessions, List<String> wordsWithoutMeaning) {

	@Override
	public String toString() {
		return """
				Replaced notebooks: %d
				Notebooks: %d, labels: %d
				Words: %d, meanings: %d, topics: %d
				Study records: %d, practice records: %d (not transferred: %d)
				Lessons: %d, not transferred: %d
				  %s
				Readings: %d, listenings: %d
				Writings, chats, live conversations, shadowings and pronunciations: %d, recordings: %d
				Other practice sessions (not transferred): %d
				Words without a native meaning: %d
				  %s""".formatted(replacedNotebooks, notebooks, labels, words, meanings, topics, studyRecords,
				practiceRecords, skippedStudies, lessons, skippedLessons.size(), String.join("\n  ", skippedLessons),
				readings, listenings, sessions, recordings, skippedSessions, wordsWithoutMeaning.size(), String.join("\n  ", wordsWithoutMeaning));
	}

}
