package com.vocafolio.suggestion;

import java.util.Locale;

public final class Languages {

	private Languages() {
	}

	/** The English name the AI is given, for example "Italian" for "it". */
	public static String name(String code) {
		return Locale.of(code).getDisplayLanguage(Locale.ENGLISH);
	}

}
