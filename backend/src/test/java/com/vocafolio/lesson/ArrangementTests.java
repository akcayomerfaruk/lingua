package com.vocafolio.lesson;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

/** Which words of an arranged sentence stay, and which one comes next. */
class ArrangementTests {

	private static final List<String> TOKENS = List.of("outage.", "She", "devastated", "sudden", "was", "by", "the");

	private static final Exercise SHE = new Exercise("She was devastated by the sudden outage.", "Yıkıldı.", List.of(), List.of());

	@Test
	void theRightBeginningStaysAndTheNextWordFollows() {
		assertThat(words()).containsExactly("She");
		assertThat(words("She")).containsExactly("She", "was");
		assertThat(words("She", "was", "outage.")).containsExactly("She", "was", "devastated");
		assertThat(words("She", "was", "sudden", "outage.")).containsExactly("She", "was", "devastated");
		assertThat(words("was", "She")).containsExactly("She");
	}

	@Test
	void aCompleteSentenceNeedsNothing() {
		var complete = arrange(SHE, TOKENS, "She", "was", "devastated", "by", "the", "sudden", "outage.");
		assertThat(complete.next()).isNull();
		assertThat(complete.right()).hasSize(7);
	}

	@Test
	void anotherRightOrderIsFollowed() {
		var tokens = List.of("when", "canceled.", "They", "it", "left", "was");
		var exercise = new Exercise("They left when it was canceled.", "Gittiler.", List.of(),
				List.of("When it was canceled, they left.", "When it ended, they left."));
		assertThat(texts(tokens, arrange(exercise, tokens, "when", "it", "left").withNext()))
			.containsExactly("when", "it", "was");
		assertThat(texts(tokens, arrange(exercise, tokens).withNext())).as("the sentence itself comes first")
			.containsExactly("They");
	}

	@Test
	void aWordThatAppearsTwiceIsUsedTwice() {
		var tokens = List.of("the", "saw", "cat", "The", "dog.");
		var exercise = new Exercise("The cat saw the dog.", "Kedi köpeği gördü.", List.of(), List.of());
		assertThat(arrange(exercise, tokens).withNext()).as("written the same way").containsExactly(3);
		assertThat(arrange(exercise, tokens, "the", "cat", "saw").withNext()).containsExactly(0, 2, 1, 3);
	}

	private static List<String> words(String... order) {
		return texts(TOKENS, arrange(SHE, TOKENS, order).withNext());
	}

	private static Arrangement arrange(Exercise exercise, List<String> tokens, String... order) {
		return Arrangement.of(exercise, tokens, Stream.of(order).map(tokens::indexOf).toList());
	}

	private static List<String> texts(List<String> tokens, List<Integer> positions) {
		return positions.stream().map(tokens::get).toList();
	}

}
