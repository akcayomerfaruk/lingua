package com.vocafolio.reading;

import java.util.List;

/** A checked question as the receipt carries it and the history stores it. */
record StoredQuestion(String question, List<String> options, int answer, String explanation, String evidence) {
}
