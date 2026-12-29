package com.vocafolio.suggestion;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import com.vocafolio.notebook.NotebookInfo;
import com.vocafolio.suggestion.WordDetails.Pronunciation;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class SuggestionRulesTests {

	private static final NotebookInfo ENGLISH_FOR_TURKS = new NotebookInfo(1L, "en", "tr", List.of());

	@ParameterizedTest
	@CsvSource({ "phrasal verb, verb", "modal auxiliary verb, verb", "proper noun, noun", "adjectival phrase, adjective",
			"adverbial phrase, adverb", "prepositional phrase, preposition", "subordinating conjunction, conjunction",
			"determiner, article", "ordinal number, numeral", "Multi-word_Verb, verb", "pronoun, pronoun",
			"adv, adverb", "countable noun, noun" })
	void specificWordTypesBecomeOneOfTheTen(String name, String type) {
		assertThat(PartsOfSpeech.normalize(name)).isEqualTo(type);
	}

	@Test
	void unknownWordTypesBecomeEmpty() {
		assertThat(PartsOfSpeech.normalize("idiom")).isNull();
		assertThat(PartsOfSpeech.normalize(null)).isNull();
	}

	@Test
	void anInflectedWordKeepsTheSoundOfItsStem() {
		assertThat(PronunciationReview.conflicts("grudges", ENGLISH_FOR_TURKS,
				new Pronunciation("/ˈɡrʌd.ɪz/", "GRUH-diz", "note")))
			.hasSize(2);
		assertThat(PronunciationReview.conflicts("grudges", ENGLISH_FOR_TURKS,
				new Pronunciation("/ˈɡrʌdʒɪz/", "GRAC-iz", "note")))
			.isEmpty();
	}

	@Test
	void turkishReadingsUseTurkishLetters() {
		assertThat(PronunciationReview.conflicts("orange", ENGLISH_FOR_TURKS,
				new Pronunciation("/ˈɒrɪndʒ/", "O-riç", "note")))
			.containsExactly("The IPA contains /dʒ/: the Turkish reading needs c, not ç or j.",
					"The IPA contains /n/: keep n in the reading.");
		assertThat(PronunciationReview.conflicts("orange", new NotebookInfo(1L, "it", "tr", List.of()),
				new Pronunciation("x", "y", "z")))
			.isEmpty();
	}

	@Test
	void onlyADifferentSpellingIsACorrection() {
		assertThat(Spelling.correction("vilain", " villain ")).isEqualTo("villain");
		assertThat(Spelling.correction("perche", "perché")).isEqualTo("perché");
		assertThat(Spelling.correction("Haus", "haus")).isNull();
		assertThat(Spelling.correction("ice  cream", "ice cream")).isNull();
		assertThat(Spelling.correction("villain", "")).isNull();
		assertThat(Spelling.correction("villain", null)).isNull();
		assertThat(Spelling.correction("villain", "x".repeat(201))).isNull();
	}

	@Test
	void relatedWordsGoOnePerLine() {
		assertThat(WordSuggester.wordFamily("teach: öğretmek, teacher: öğretmen, öğretim: teaching"))
			.isEqualTo("teach: öğretmek\nteacher: öğretmen\nöğretim: teaching");
		assertThat(WordSuggester.wordFamily("teach: öğretmek\nteacher: öğretmen"))
			.isEqualTo("teach: öğretmek\nteacher: öğretmen");
		assertThat(WordSuggester.wordFamily("bianco, nero")).isEqualTo("bianco, nero");
		assertThat(WordSuggester.wordFamily("  ")).isNull();
	}

}
