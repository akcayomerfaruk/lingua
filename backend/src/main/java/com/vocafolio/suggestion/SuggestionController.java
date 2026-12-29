package com.vocafolio.suggestion;

import com.vocafolio.account.AccountPrincipal;

import jakarta.validation.Valid;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The ✨ buttons of the word and topic forms. Suggestions fill the form; nothing is saved here. */
@RestController
@RequestMapping("/api/notebooks/{notebookId}")
class SuggestionController {

	private final WordSuggester words;

	private final TopicSuggester topics;

	SuggestionController(WordSuggester words, TopicSuggester topics) {
		this.words = words;
		this.topics = topics;
	}

	@PostMapping("/words/suggest")
	SuggestionResponses.Senses senses(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@Valid @RequestBody SuggestionRequests.Senses request) {
		return words.senses(user.getId(), notebookId, request);
	}

	@PostMapping("/words/suggest/details")
	SuggestionResponses.Details details(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @Valid @RequestBody SuggestionRequests.Details request) {
		return words.details(user.getId(), notebookId, request);
	}

	@PostMapping("/topics/suggest")
	SuggestionResponses.Topic topic(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@Valid @RequestBody SuggestionRequests.Topic request) {
		return topics.suggest(user.getId(), notebookId, request);
	}

}
