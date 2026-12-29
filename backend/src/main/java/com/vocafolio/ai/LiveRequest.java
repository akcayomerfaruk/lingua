package com.vocafolio.ai;

/**
 * Asks for a token with which a browser may hold one live conversation.
 * @param instruction what the model is told before the conversation; the token fixes it
 */
public record LiveRequest(String model, String instruction) {
}
