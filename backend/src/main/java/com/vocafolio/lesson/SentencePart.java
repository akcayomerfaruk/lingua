package com.vocafolio.lesson;

/**
 * Words of a sentence that belong together, matched with the words of its translation.
 * @param words as they stand in the sentence
 * @param nativeWords the words of the translation that say the same; a hyphen marks a piece of a word
 * @param verb the verb among {@code words}, otherwise empty
 * @param basic the dictionary form of {@code verb}, empty without one
 * @param studied the words of the studied word or structure among {@code words}, otherwise empty
 */
record SentencePart(String words, String nativeWords, String verb, String basic, String studied) {

	SentencePart {
		words = words == null ? "" : words.strip();
		nativeWords = nativeWords == null ? "" : nativeWords.strip();
		verb = verb == null ? "" : verb.strip();
		basic = basic == null ? "" : basic.strip();
		studied = studied == null ? "" : studied.strip();
	}

}
