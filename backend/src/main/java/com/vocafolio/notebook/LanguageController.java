package com.vocafolio.notebook;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class LanguageController {

	private final LanguageRepository languages;

	LanguageController(LanguageRepository languages) {
		this.languages = languages;
	}

	@GetMapping("/api/languages")
	List<LanguageResponse> list() {
		return languages.findAllByOrderByPosition().stream().map(LanguageResponse::of).toList();
	}

}
