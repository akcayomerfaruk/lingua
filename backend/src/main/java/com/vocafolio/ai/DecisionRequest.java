package com.vocafolio.ai;

import java.time.Duration;
import java.util.Map;

/**
 * Yes/no questions about one text.
 * @param operation a fixed name for the log; never user text
 * @param input what the questions are about
 * @param questions by ids of letters, digits, _ and -; the model does not see the ids
 */
public record DecisionRequest(String operation, String input, Map<String, String> questions, Duration timeout) {
}
