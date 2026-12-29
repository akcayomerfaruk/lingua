package com.vocafolio.suggestion;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Maps the many names a model uses for a word type to the ten types a notebook knows. */
public final class PartsOfSpeech {

	static final List<String> ALL = List.of("noun", "verb", "adjective", "adverb", "pronoun", "preposition",
			"conjunction", "interjection", "article", "numeral");

	private static final Map<String, String> ALIASES = Map.ofEntries(Map.entry("n", "noun"),
			Map.entry("gerund", "noun"), Map.entry("v", "verb"), Map.entry("adj", "adjective"),
			Map.entry("adv", "adverb"), Map.entry("prep", "preposition"), Map.entry("conj", "conjunction"));

	/** Checked in order: "phrasal verb" must win over "verb" inside a longer name. */
	private static final List<Map.Entry<String, String>> PHRASES = List.of(Map.entry("phrasal verb", "verb"),
			Map.entry("verb phrase", "verb"), Map.entry("multi word verb", "verb"),
			Map.entry("particle construction", "verb"), Map.entry("auxiliary", "verb"), Map.entry("modal", "verb"),
			Map.entry("noun phrase", "noun"), Map.entry("proper noun", "noun"), Map.entry("common noun", "noun"),
			Map.entry("adjectival", "adjective"), Map.entry("adjective", "adjective"),
			Map.entry("adverbial", "adverb"), Map.entry("adverb", "adverb"),
			Map.entry("prepositional", "preposition"), Map.entry("preposition", "preposition"),
			Map.entry("conjunction", "conjunction"), Map.entry("interjection", "interjection"),
			Map.entry("exclamation", "interjection"), Map.entry("determiner", "article"),
			Map.entry("article", "article"), Map.entry("cardinal", "numeral"), Map.entry("ordinal", "numeral"),
			Map.entry("number", "numeral"), Map.entry("numeral", "numeral"), Map.entry("pronoun", "pronoun"),
			Map.entry("noun", "noun"), Map.entry("verb", "verb"));

	private PartsOfSpeech() {
	}

	/** Null when the name fits no type. */
	public static String normalize(String name) {
		if (name == null) {
			return null;
		}
		String key = name.toLowerCase(Locale.ROOT).replace('_', ' ').replace('-', ' ').strip().replaceAll("\\s+", " ");
		if (ALL.contains(key)) {
			return key;
		}
		if (ALIASES.containsKey(key)) {
			return ALIASES.get(key);
		}
		return PHRASES.stream().filter(phrase -> key.contains(phrase.getKey())).map(Map.Entry::getValue).findFirst()
			.orElse(null);
	}

}
