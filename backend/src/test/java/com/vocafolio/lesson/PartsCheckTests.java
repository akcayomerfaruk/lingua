package com.vocafolio.lesson;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.stream.IntStream;

import com.vocafolio.entry.EntryKind;

import org.junit.jupiter.api.Test;

class PartsCheckTests {

	/** Takes words, native words, "verb > basic form", studied words, and so on. */
	private static DraftSentence draft(String sentence, String translation, String... parts) {
		return new DraftSentence("", SentenceForm.STATEMENT, sentence, translation, null,
				IntStream.range(0, parts.length / 4).mapToObj(i -> {
					String[] verb = (parts[4 * i + 2] + " > ").split(" > ", -1);
					return new SentencePart(parts[4 * i], parts[4 * i + 1], verb[0], verb[1], parts[4 * i + 3]);
				}).toList(), List.of());
	}

	private static String problems(DraftSentence draft) {
		return String.join(" ", PartsCheck.problems(draft, EntryKind.WORD, "above"));
	}

	@Test
	void everyWordOfBothLanguagesHasItsPlace() {
		var fitting = draft("The sun was above the hills.", "Güneş tepelerin üzerindeydi.", "The sun", "güneş", "", "",
				"was", "-ydi", "was > be", "", "above", "üzerinde-", "", "above", "the hills.", "tepelerin", "", "");
		assertThat(problems(fitting)).isEmpty();

		assertThat(problems(draft("Put the picture above the bed.", "Resmi yatağın üstüne koy.", "Put", "koy", "Put > put", "",
				"the picture", "Resmi", "", "", "above the bed", "üstüne", "", "above")))
			.contains("No part has these words of the translation: yatağin");
		assertThat(problems(draft("The sun shone above the hills.", "Güneş tepelerin üzerindeydi.", "The sun", "Güneş", "",
				"", "shone", "parladı", "shone > shine", "", "above", "üzerindeydi", "", "above", "the hills", "tepelerin", "", "")))
			.contains("\"parladi\" in native_words does not stand in the translation");
		assertThat(problems(draft("The sun was above the hills.", "Güneş tepelerin üzerindeydi.", "The sun", "Güneş", "",
				"", "above", "üzerindeydi", "", "above", "the hills", "tepelerin", "", "")))
			.contains("give the sentence again");
		assertThat(problems(draft("Above us.", "Üstümüzde.", "us", "-müzde", "", "", "Above", "Üstü-", "", "above")))
			.contains("in its order");
	}

	@Test
	void dottedAndDotlessLettersAreTheSame() {
		assertThat(problems(draft("The light is above it.", "IŞIK onun üstünde.", "The light", "ışık", "", "", "is above",
				"üstünde", "", "above", "it", "onun", "", ""))).isEmpty();
	}

	@Test
	void theStudiedWordStaysHidden() {
		assertThat(problems(draft("It is above us.", "O üstümüzde.", "It is", "O", "is > be", "", "above us", "üstümüzde", "", "")))
			.contains("studied must quote");
		assertThat(problems(draft("It is above us.", "O üstümüzde.", "It is", "O", "is > be", "is", "above us", "üstümüzde", "", "")))
			.contains("every place");
		assertThat(problems(draft("It is above us.", "O üstümüzde.", "It is", "O", "is > be", "", "above us", "üstümüzde", "",
				"over")))
			.contains("studied must quote");
	}

	@Test
	void noWordOfAPartIsLeftOut() {
		var draft = draft("The cat jumped above our heads.", "Kedi başımızın üzerinden atladı.", "The cat jumped",
				"Kedi atladı", "jumped > jump", "", "above", "üzerinden", "", "above", "our heads", "başımızın", "", "");
		assertThat(problems(draft)).isEmpty();
		assertThat(Hint.of(draft.parts()).parts()).extracting(Hint.Part::text)
			.containsExactly("The cat (jump)", "____", "our heads");

		assertThat(Hint.of(List.of(new SentencePart("was above", "üzerindeydi", "was", "be", "above"))).parts())
			.containsExactly(new Hint.Part("üzerindeydi", "be ____", true));
		assertThat(problems(draft("The cat jumped above us.", "Kedi üzerimizden atladı.", "The cat jumped", "Kedi atladı",
				" > jump", "", "above us", "üzerimizden", "", "above")))
			.contains("There must be 3 to 6 parts.", "verb must quote");
	}

	@Test
	void aWordTheNativeLanguageLeavesOutJoinsItsNeighbour() {
		var draft = draft("The water is above the mark.", "Su çizginin üstünde.", "The water", "Su", "", "", "is", "",
				"is > be", "", "above", "üstünde", "", "above", "the mark", "çizginin", "", "");
		assertThat(problems(draft)).isEmpty();
		assertThat(Hint.of(draft.parts()).parts()).extracting(Hint.Part::text)
			.containsExactly("The water", "be ____", "the mark");

		assertThat(draft("Above it is.", "Üstünde.", "Above", "Üstünde", "", "above", "it is", "", "is > be", "").parts())
			.containsExactly(new SentencePart("Above it is", "Üstünde", "is", "be", "above"));
	}

	@Test
	void halfOfThePartsCanBeOpenedRoundedDown() {
		var openable = new SentencePart("us", "biz", "", "", "");
		var gap = new SentencePart("above", "üstünde", "", "", "above");
		assertThat(IntStream.rangeClosed(1, 6).mapToObj(count -> {
			List<SentencePart> parts = new ArrayList<>(Collections.nCopies(count, openable));
			parts.add(gap);
			return Hint.of(parts).most();
		})).as("a part that is only the gap does not count").containsExactly(1, 1, 1, 2, 2, 3);
	}

	@Test
	void aHintShowsBasicFormsAndGaps() {
		var draft = draft("Stars twinkled above us.", "Yıldızlar üstümüzde parıldadı.", "Stars", "Yıldızlar", "", "",
				"twinkled", "parıldadı.", "twinkled > twinkle", "", "above us.", "üstümüzde", "", "above");
		assertThat(problems(draft)).isEmpty();
		assertThat(Hint.of(draft.parts()).parts()).containsExactly(new Hint.Part("Yıldızlar", "Stars", false),
				new Hint.Part("parıldadı", "twinkle", false), new Hint.Part("üstümüzde", "____ us", true));

		assertThat(problems(draft("Stars twinkled above us.", "Yıldızlar üstümüzde parıldadı.", "Stars", "Yıldızlar", "",
				"", "twinkled", "parıldadı", "twinkled > twinkle-d", "", "above us.", "üstümüzde", "", "above")))
			.contains("plain dictionary form");
	}

}
