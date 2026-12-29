package com.vocafolio.stats;

import java.time.LocalDate;

/**
 * Different words and topics studied on one day; studying one twice counts once.
 * {@code practiced} counts finished practices, such as readings, each once.
 */
record DailyCount(LocalDate day, int learned, int reviewed, int practiced) {
}
