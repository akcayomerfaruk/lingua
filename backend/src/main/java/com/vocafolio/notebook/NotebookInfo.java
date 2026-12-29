package com.vocafolio.notebook;

import java.util.List;

/** What other modules may know about a notebook; languages are given by code. */
public record NotebookInfo(Long id, String targetLanguage, String nativeLanguage, List<String> helperLanguages) {

	/** Meanings are written in the native language or in a helper language. */
	public boolean acceptsMeaningIn(String languageCode) {
		return nativeLanguage.equals(languageCode) || helperLanguages.contains(languageCode);
	}

}
