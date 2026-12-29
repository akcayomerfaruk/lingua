package com.vocafolio.suggestion;

import java.util.Map;

/** One common meaning of a word; meanings are keyed by language code. */
record Sense(String partOfSpeech, Map<String, String> meanings) {
}
