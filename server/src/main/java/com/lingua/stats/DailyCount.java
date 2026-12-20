package com.lingua.stats;

import java.time.LocalDate;

/** Different words and topics studied on one day; studying one twice counts once. */
record DailyCount(LocalDate day, int learned, int reviewed) {
}
