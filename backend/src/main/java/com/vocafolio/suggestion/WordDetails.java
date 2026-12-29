package com.vocafolio.suggestion;

/** The form fields of one chosen sense. The model fills them in this order. */
public record WordDetails(String partOfSpeech, String phonetic, String phoneticNative, String pronunciationNoteNative,
		String level, String definitionTarget, String exampleSentence, String exampleTranslation, String synonyms,
		String antonyms, String wordFamily) {

	WordDetails withPronunciation(Pronunciation pronunciation) {
		return new WordDetails(partOfSpeech, pronunciation.phonetic(), pronunciation.phoneticNative(),
				pronunciation.pronunciationNoteNative(), level, definitionTarget, exampleSentence, exampleTranslation,
				synonyms, antonyms, wordFamily);
	}

	Pronunciation pronunciation() {
		return new Pronunciation(phonetic, phoneticNative, pronunciationNoteNative);
	}

	public record Pronunciation(String phonetic, String phoneticNative, String pronunciationNoteNative) {
	}

}
