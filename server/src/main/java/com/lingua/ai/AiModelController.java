package com.lingua.ai;

import java.util.List;

import com.lingua.account.AccountPrincipal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The models on offer and the one the user chose for lessons and suggestions. */
@RestController
@RequestMapping("/api/ai/models")
class AiModelController {

	private final AiPreferences preferences;

	AiModelController(AiPreferences preferences) {
		this.preferences = preferences;
	}

	/** {@code selectedModel} is the model used when a request names none. */
	record ModelsResponse(String defaultModel, String selectedModel, List<String> models) {
	}

	record SelectRequest(@NotBlank String model) {
	}

	@GetMapping
	ModelsResponse models(@AuthenticationPrincipal AccountPrincipal user) {
		return response(user.getId());
	}

	@PutMapping("/selected")
	ModelsResponse select(@AuthenticationPrincipal AccountPrincipal user, @Valid @RequestBody SelectRequest request) {
		preferences.choose(user.getId(), request.model().strip());
		return response(user.getId());
	}

	private ModelsResponse response(Long userId) {
		return new ModelsResponse(preferences.defaultModel(), preferences.modelFor(userId, null),
				preferences.catalog());
	}

}
