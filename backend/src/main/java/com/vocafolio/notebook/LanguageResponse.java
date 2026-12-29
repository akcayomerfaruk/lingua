package com.vocafolio.notebook;

record LanguageResponse(String code, String name, String nativeName) {

	static LanguageResponse of(Language language) {
		return new LanguageResponse(language.getCode(), language.getName(), language.getNativeName());
	}

}
