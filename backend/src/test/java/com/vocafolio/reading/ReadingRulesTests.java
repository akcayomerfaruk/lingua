package com.vocafolio.reading;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import com.vocafolio.common.error.ApiException;

import org.junit.jupiter.api.Test;

class ReadingRulesTests {

	@Test
	void wordsAreWhatWhitespaceSeparates() {
		assertThat(ReadingRules.wordCount("  Il gatto\n\nnero  dorme. ")).isEqualTo(4);
		assertThat(ReadingRules.wordCount("   ")).isZero();
		assertThat(BrowserReadings.text(200)).satisfies(text -> assertThat(ReadingRules.wordCount(text)).isEqualTo(200));
	}

	@Test
	void namesAreComparedWithoutCaseOrSpacing() {
		assertThat(ReadingRules.normalize("  Al   MARE ")).isEqualTo(ReadingRules.normalize("al mare"));
		assertThat(ReadingRules.normalize("ﬁne")).as("compatibility letters are unfolded").isEqualTo("fine");
	}

	@Test
	void anOwnTextIsTitledByItsFirstLineShortenedAtAWord() {
		assertThat(ReadingRules.excerptTitle("Il mio giorno\nOggi ho letto.")).isEqualTo("Il mio giorno");
		String long_ = "Questa è una frase molto lunga che continua ancora e ancora senza fermarsi mai per niente";
		String title = ReadingRules.excerptTitle(long_);
		assertThat(title).endsWith("…").doesNotContain("niente");
		assertThat(title.length()).isLessThanOrEqualTo(73);
		assertThat(long_).startsWith(title.substring(0, title.length() - 1));
	}

	@Test
	void sentencesSplitAtEndMarksAndLinesAndAlsoWithoutLeadingMarks() {
		assertThat(ReadingRules.sentences("Marco legge. Anna scrive!\n- Il cane dorme?"))
			.containsExactly("Marco legge.", "Anna scrive!", "- Il cane dorme?", "Il cane dorme?");
		assertThat(ReadingRules.sentences("Il sig. rossi arriva.")).as("a lower-case word does not start a sentence")
			.containsExactly("Il sig. rossi arriva.");
	}

	@Test
	void selectionsCountCodePointsLikeTheBrowser() {
		String passage = "🙂 Il mare è blu.";
		ReadingRules.Span span = ReadingRules.locate(passage, "mare", 5, 9);
		assertThat(span.of(passage)).isEqualTo("mare");
		assertThatThrownBy(() -> ReadingRules.locate(passage, "mare", 6, 10)).isInstanceOf(ApiException.class)
			.hasFieldOrPropertyWithValue("code", "invalid_selection");
		assertThatThrownBy(() -> ReadingRules.locate(passage, "blu", 14, 99)).isInstanceOf(ApiException.class);
	}

	@Test
	void aSelectionCuttingAWordOrWithoutLettersIsIncomplete() {
		String passage = "Il gatto dorme.";
		assertThat(ReadingRules.incomplete(passage, trimmed(passage, "gat"), "it")).isTrue();
		assertThat(ReadingRules.incomplete(passage, trimmed(passage, " gatto "), "it")).isFalse();
		assertThat(ReadingRules.incomplete(passage, trimmed(passage, "."), "it")).isTrue();
		String japanese = "猫が寝る。";
		assertThat(ReadingRules.incomplete(japanese, ReadingRules.locate(japanese, "猫", 0, 1), "ja"))
			.as("without spaces any characters may form a word").isFalse();
	}

	@Test
	void aWholeSentenceNeedsThreeWordsAndMayLeaveOutItsEndMark() {
		List<String> sentences = ReadingRules.sentences("Il gatto nero dorme. Ciao!");
		assertThat(ReadingRules.wholeSentence("Il gatto nero dorme", sentences, "it")).isTrue();
		assertThat(ReadingRules.wholeSentence("Il gatto nero dorme.", sentences, "it")).isTrue();
		assertThat(ReadingRules.wholeSentence("gatto nero dorme", sentences, "it")).isFalse();
		assertThat(ReadingRules.wholeSentence("Ciao", sentences, "it")).isFalse();
	}

	@Test
	void theExampleSentencesAreTheOnesTheSelectionTouches() {
		String passage = "Marco legge. Anna scrive. Il cane dorme.";
		assertThat(ReadingRules.touching(passage, ReadingRules.locate(passage, "scrive", 18, 24)))
			.containsExactly("Anna scrive.");
	}

	@Test
	void turkishWrittenWithoutItsLettersIsNoticed() {
		assertThat(ReadingRules.turkishInAscii("Bu cumle icin ornek")).isTrue();
		assertThat(ReadingRules.turkishInAscii("Bu cümle için örnek")).isFalse();
	}

	@Test
	void questionsNeedEvidenceFromTheTextAndDifferentOptions() {
		String passage = BrowserReadings.text(40);
		var good = BrowserReadings.JSON.readValue(BrowserReadings.questions(passage), Drafts.Questions.class);
		ReadingWriter.checkQuestions(passage, good);

		var invented = BrowserReadings.JSON.readValue(BrowserReadings.questions("Un testo diverso da questo"),
				Drafts.Questions.class);
		assertThatThrownBy(() -> ReadingWriter.checkQuestions(passage, invented)).isInstanceOf(DraftProblem.class);

		var twice = new Drafts.Questions(List.of(good.questions().get(0), good.questions().get(0),
				good.questions().get(1), good.questions().get(2)));
		assertThatThrownBy(() -> ReadingWriter.checkQuestions(passage, twice)).isInstanceOf(DraftProblem.class);

		Drafts.Question first = good.questions().get(0);
		var sameOptions = new Drafts.Questions(List.of(new Drafts.Question(first.question(), List.of("Marco", " marco "),
				0, first.explanation(), first.evidence()), good.questions().get(1), good.questions().get(2),
				good.questions().get(3)));
		assertThatThrownBy(() -> ReadingWriter.checkQuestions(passage, sameOptions)).isInstanceOf(DraftProblem.class);
	}

	private static ReadingRules.Span trimmed(String passage, String selection) {
		int start = passage.indexOf(selection);
		return ReadingRules.trim(passage, ReadingRules.locate(passage, selection, start, start + selection.length()));
	}

}
