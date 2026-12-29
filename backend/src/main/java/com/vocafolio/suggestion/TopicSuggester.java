package com.vocafolio.suggestion;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

import com.vocafolio.ai.AiAssistant;
import com.vocafolio.ai.AiException;
import com.vocafolio.ai.AiPreferences;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.notebook.NotebookAccess;
import com.vocafolio.notebook.NotebookInfo;

import org.springframework.stereotype.Service;

/** Writes a short explanation and a level for a grammar topic. One call, no cache. */
@Service
class TopicSuggester {

	private static final Duration TIMEOUT = Duration.ofSeconds(25);

	private static final Set<String> LEVELS = Set.of("A1", "A2", "B1", "B2", "C1", "C2");

	private final NotebookAccess notebooks;

	private final AiAssistant ai;

	private final AiPreferences preferences;

	TopicSuggester(NotebookAccess notebooks, AiAssistant ai, AiPreferences preferences) {
		this.notebooks = notebooks;
		this.ai = ai;
		this.preferences = preferences;
	}

	private record Answer(String correctedTitle, String description, String level) {
	}

	SuggestionResponses.Topic suggest(Long userId, Long notebookId, SuggestionRequests.Topic request) {
		NotebookInfo notebook = notebooks.require(userId, notebookId);
		String model = preferences.modelFor(userId, null);
		Map<String, Object> input = new LinkedHashMap<>();
		String title = request.title().strip();
		input.put("title", title);
		input.put("existing_description", request.description() == null ? "" : request.description().strip());
		input.put("existing_level", request.level() == null ? "" : request.level());
		input.put("target_language", Languages.name(notebook.targetLanguage()));
		input.put("native_language", Languages.name(notebook.nativeLanguage()));
		Answer answer = ai.generate(userId, new AiRequest<>("suggest_topic", model, SuggestionPrompts.TOPIC, input,
				SuggestionSchemas.TOPIC, Answer.class, TIMEOUT));

		String description = answer.description() == null ? "" : answer.description().strip();
		if (description.length() < 10 || description.length() > 1500 || !LEVELS.contains(answer.level())) {
			throw AiException.invalidResponse();
		}
		return new SuggestionResponses.Topic(Spelling.correction(title, answer.correctedTitle()), description,
				answer.level(), model);
	}

}
