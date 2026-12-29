package com.vocafolio.entry;

import java.time.LocalDate;
import java.util.Locale;

import com.vocafolio.notebook.NotebookInfo;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** What a lesson needs to know about a word or topic. */
@Component
@Transactional(readOnly = true)
public class EntryContent {

	private final WordRepository words;

	private final TopicRepository topics;

	EntryContent(WordRepository words, TopicRepository topics) {
		this.words = words;
		this.topics = topics;
	}

	/**
	 * {@code meaning} is a word's native meaning or a topic's description; the part of speech and the
	 * pronunciation fields are null for a topic.
	 */
	public record Content(String term, String meaning, String partOfSpeech, String level, String phonetic,
			String phoneticNative, String pronunciationNote, LocalDate nextReviewDate) {

		/** The content as an edit would leave it. */
		Content edited(String term, String meaning, PartOfSpeech partOfSpeech, Level level) {
			return new Content(term.strip(), meaning.strip(), code(partOfSpeech), name(level), phonetic, phoneticNative,
					pronunciationNote, nextReviewDate);
		}

	}

	public Content read(NotebookInfo notebook, EntryKind kind, Long id) {
		return switch (kind) {
			case WORD -> of(words.findByIdAndNotebookId(id, notebook.id()).orElseThrow(EntryErrors::wordNotFound),
					notebook.nativeLanguage());
			case TOPIC ->
				of(topics.findByIdAndNotebookId(id, notebook.id()).orElseThrow(EntryErrors::topicNotFound));
		};
	}

	static Content of(Word word, String nativeLanguage) {
		return new Content(word.getTerm(), word.getMeanings().get(nativeLanguage), code(word.getPartOfSpeech()),
				name(word.getLevel()), word.getPhonetic(), word.getPhoneticNative(), word.getPronunciationNoteNative(),
				word.getNextReviewDate());
	}

	static Content of(Topic topic) {
		return new Content(topic.getTitle(), topic.getDescription(), null, name(topic.getLevel()), null, null, null,
				topic.getNextReviewDate());
	}

	private static String name(Enum<?> value) {
		return value == null ? null : value.name();
	}

	private static String code(Enum<?> value) {
		return value == null ? null : value.name().toLowerCase(Locale.ROOT);
	}

}
