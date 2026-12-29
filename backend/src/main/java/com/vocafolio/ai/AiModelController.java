package com.vocafolio.ai;

import java.util.List;

import com.vocafolio.account.AccountPrincipal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The models on offer and the ones the user chose: one that writes, one that reads aloud and one that talks. */
@RestController
@RequestMapping("/api/ai/models")
class AiModelController {

	private final AiPreferences preferences;

	AiModelController(AiPreferences preferences) {
		this.preferences = preferences;
	}

	/** {@code selectedModel} is the model used when a request names none. */
	record ModelsResponse(String defaultModel, String selectedModel, List<String> models, String selectedSpeechModel,
			List<String> speechModels, String selectedLiveModel, List<String> liveModels) {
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

	@PutMapping("/selected-speech")
	ModelsResponse selectSpeech(@AuthenticationPrincipal AccountPrincipal user,
			@Valid @RequestBody SelectRequest request) {
		preferences.chooseSpeech(user.getId(), request.model().strip());
		return response(user.getId());
	}

	@PutMapping("/selected-live")
	ModelsResponse selectLive(@AuthenticationPrincipal AccountPrincipal user,
			@Valid @RequestBody SelectRequest request) {
		preferences.chooseLive(user.getId(), request.model().strip());
		return response(user.getId());
	}

	private ModelsResponse response(Long userId) {
		return new ModelsResponse(preferences.defaultModel(), preferences.modelFor(userId, null),
				preferences.catalog(), preferences.speechModelFor(userId), preferences.speechCatalog(),
				preferences.liveModelFor(userId), preferences.liveCatalog());
	}

}
