package com.vocafolio.ai;

import java.time.Duration;

/** A text to be read aloud word for word. */
public record SpeechRequest(String model, String text, Duration timeout) {
}
