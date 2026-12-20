package com.lingua.ai;

import java.util.List;
import java.util.stream.Stream;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The models a request may name, so the user can try another one when the usual one fails. */
@RestController
@RequestMapping("/api/ai/models")
class AiModelController {

	private final AiProperties properties;

	AiModelController(AiProperties properties) {
		this.properties = properties;
	}

	record ModelsResponse(String defaultModel, List<String> models) {
	}

	@GetMapping
	ModelsResponse models() {
		return new ModelsResponse(properties.defaultModel(),
				Stream.concat(Stream.of(properties.defaultModel()), properties.models().stream()).distinct().toList());
	}

}
