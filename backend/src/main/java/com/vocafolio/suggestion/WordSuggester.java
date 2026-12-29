package com.vocafolio.suggestion;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiException;
import com.vocafolio.ai.AiPreferences;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.notebook.NotebookInfo;

import org.springframework.stereotype.Service;

/**
 * Fills the word form in two steps: first the common senses, so the learner picks the one they mean,
 * then the fields of that sense. Holds no database connection while the AI answers.
 */
@Service
class WordSuggester {

	private static final Duration SENSES_TIMEOUT = Duration.ofSeconds(25);

	private static final Duration DETAILS_TIMEOUT = Duration.ofSeconds(30);

	private static final Set<String> LEVELS = Set.of("A1", "A2", "B1", "B2", "C1", "C2");

	/** "teach: öğretmek, teacher: öğretmen": a comma followed by the next "word:". */
	private static final Pattern FAMILY_SEPARATOR = Pattern.compile("(?U),\\s*(?=\\w+\\s*:)");

	private final NotebookAccess notebooks;

	private final AiAssistant ai;

	private final AiPreferences preferences;

	private final SuggestionCache cache;

	private final PronunciationReview pronunciation;

	WordSuggester(NotebookAccess notebooks, AiAssistant ai, AiPreferences preferences, SuggestionCache cache,
			PronunciationReview pronunciation) {
		this.notebooks = notebooks;
		this.ai = ai;
		this.preferences = preferences;
		this.cache = cache;
		this.pronunciation = pronunciation;
	}

	/** {@code correctedTerm} is null once cleaned if the word was spelled right. */
	private record SensesAnswer(String correctedTerm, List<Sense> senses) {
	}

	SuggestionResponses.Senses senses(Long userId, Long notebookId, SuggestionRequests.Senses request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		String model = preferences.modelFor(userId, null);
		String term = request.term().strip();
		String key = SuggestionCache.key("senses", SuggestionCache.SENSES_VERSION, model,
				SuggestionCache.normalize(term), languages(notebook));
		var cached = cache.<SensesAnswer>find(userId, key, cache.type(SensesAnswer.class));
		if (cached.isPresent()) {
			return response(cached.get(), model, SuggestionResponses.CACHE);
		}

		List<String> meaningLanguages = Stream
			.concat(Stream.of(notebook.nativeLanguage()), notebook.helperLanguages().stream())
			.toList();
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("term", term);
		input.put("target_language", Languages.name(notebook.targetLanguage()));
		input.put("meaning_languages", meaningLanguages.stream()
			.map(code -> Map.of("code", code, "language", Languages.name(code)))
			.toList());
		SensesAnswer answer = ai.generate(userId, new AiRequest<>("suggest_senses", model, SuggestionPrompts.SENSES,
				input, SuggestionSchemas.senses(meaningLanguages), SensesAnswer.class, SENSES_TIMEOUT));

		SensesAnswer cleaned = new SensesAnswer(Spelling.correction(term, answer.correctedTerm()),
				clean(answer.senses(), notebook));
		if (cleaned.senses().isEmpty()) {
			throw AiException.invalidResponse();
		}
		cache.save(userId, key, cleaned);
		return response(cleaned, model, SuggestionResponses.AI);
	}

	private static SuggestionResponses.Senses response(SensesAnswer answer, String model, String source) {
		return new SuggestionResponses.Senses(answer.correctedTerm(), answer.senses(), model, source);
	}

	SuggestionResponses.Details details(Long userId, Long notebookId, SuggestionRequests.Details request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		String model = preferences.modelFor(userId, null);
		String term = request.term().strip();
		String meaning = request.meaning().strip();
		String requestedType = PartsOfSpeech.normalize(request.partOfSpeech());
		String key = SuggestionCache.key("details", SuggestionCache.DETAILS_VERSION, model,
				SuggestionCache.normalize(term), languages(notebook), requestedType == null ? "" : requestedType,
				SuggestionCache.normalize(meaning));
		var cached = cache.<WordDetails>find(userId, key, cache.type(WordDetails.class));
		if (cached.isPresent() && complete(cached.get())) {
			return new SuggestionResponses.Details(cached.get(), model, SuggestionResponses.CACHE);
		}

		Map<String, Object> input = new LinkedHashMap<>();
		input.put("term", term);
		input.put("part_of_speech", requestedType == null ? "" : requestedType);
		input.put("sense", meaning);
		input.put("target_language", Languages.name(notebook.targetLanguage()));
		input.put("native_language", Languages.name(notebook.nativeLanguage()));
		WordDetails answer = ai.generate(userId,
				new AiRequest<>("suggest_details", model,
						SuggestionPrompts.DETAILS
								+ SuggestionPrompts.pronunciationGuide(notebook.targetLanguage(),
										notebook.nativeLanguage()),
						input, SuggestionSchemas.DETAILS, WordDetails.class, DETAILS_TIMEOUT));

		WordDetails details = clean(answer, requestedType);
		if (!complete(details)) {
			throw AiException.invalidResponse();
		}
		details = details.withPronunciation(
				pronunciation.review(userId, model, notebook, term, meaning, details.pronunciation()));
		cache.save(userId, key, details);
		return new SuggestionResponses.Details(details, model, SuggestionResponses.AI);
	}

	/** Target, native and helper languages; helpers sorted, so their order makes no other key. */
	private static String languages(NotebookInfo notebook) {
		return notebook.targetLanguage() + ">" + notebook.nativeLanguage() + "+"
				+ String.join(",", notebook.helperLanguages().stream().sorted().toList());
	}

	/** Keeps the notebook's meaning languages; a sense without a native meaning is useless. */
	private static List<Sense> clean(List<Sense> senses, NotebookInfo notebook) {
		List<Sense> result = new ArrayList<>();
		for (Sense sense : senses == null ? List.<Sense>of() : senses) {
			if (sense == null || sense.meanings() == null || result.size() == SuggestionPrompts.MAX_SENSES) {
				continue;
			}
			Map<String, String> meanings = new LinkedHashMap<>();
			sense.meanings().forEach((code, text) -> {
				if (notebook.acceptsMeaningIn(code) && text != null && !text.isBlank()) {
					meanings.put(code, text.strip());
				}
			});
			if (meanings.containsKey(notebook.nativeLanguage())) {
				result.add(new Sense(PartsOfSpeech.normalize(sense.partOfSpeech()), meanings));
			}
		}
		return result;
	}

	private static WordDetails clean(WordDetails details, String requestedType) {
		String type = PartsOfSpeech.normalize(details.partOfSpeech());
		String level = text(details.level());
		return new WordDetails(type == null ? requestedType : type, text(details.phonetic()),
				text(details.phoneticNative()), text(details.pronunciationNoteNative()),
				LEVELS.contains(level) ? level : null, text(details.definitionTarget()),
				text(details.exampleSentence()), text(details.exampleTranslation()), text(details.synonyms()),
				text(details.antonyms()), wordFamily(details.wordFamily()));
	}

	/** The fields the form needs; synonyms, antonyms and word family may be empty. */
	private static boolean complete(WordDetails details) {
		return Stream
			.of(details.partOfSpeech(), details.phonetic(), details.phoneticNative(),
					details.pronunciationNoteNative(), details.level(), details.definitionTarget(),
					details.exampleSentence(), details.exampleTranslation())
			.allMatch(value -> value != null && !value.isBlank());
	}

	/** One related word per line, even when the model separated them with commas. */
	static String wordFamily(String value) {
		String family = text(value);
		if (family == null || family.contains("\n")) {
			return family;
		}
		String[] parts = FAMILY_SEPARATOR.split(family);
		return parts.length < 2 ? family
				: String.join("\n", Stream.of(parts).map(String::strip).filter(part -> !part.isEmpty()).toList());
	}

	private static String text(String value) {
		return value == null || value.isBlank() ? null : value.strip();
	}

}
