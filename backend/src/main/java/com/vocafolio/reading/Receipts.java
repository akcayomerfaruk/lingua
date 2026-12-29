package com.vocafolio.reading;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.stereotype.Component;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Signed receipts carry checked questions and candidate entries to the browser and back, so nothing
 * half-made is stored. A receipt is bound to one user, one notebook and one purpose and lasts a day.
 * The key is made at start-up: after a restart old receipts are refused and the step is repeated.
 */
@Component
class Receipts {

	static final String QUESTIONS = "questions";

	static final String CANDIDATE = "candidate";

	private static final Duration LIFETIME = Duration.ofDays(1);

	private final byte[] key = new byte[32];

	private final JsonMapper json;

	private final Clock clock;

	Receipts(JsonMapper json, Clock clock) {
		this.json = json;
		this.clock = clock;
		new SecureRandom().nextBytes(key);
	}

	String seal(Long userId, Long notebookId, String purpose, Object value) {
		Map<String, Object> packet = new LinkedHashMap<>();
		packet.put("user", userId);
		packet.put("notebook", notebookId);
		packet.put("purpose", purpose);
		packet.put("expires", clock.instant().plus(LIFETIME).getEpochSecond());
		packet.put("value", value);
		String body = Base64.getUrlEncoder().withoutPadding().encodeToString(json.writeValueAsBytes(packet));
		return body + "." + sign(body);
	}

	/** Fails with 400 {@code invalid_selection} for any receipt this server did not give for this use. */
	<T> T open(String receipt, Long userId, Long notebookId, String purpose, Class<T> type) {
		try {
			int dot = receipt.lastIndexOf('.');
			if (dot < 0) {
				throw ReadingErrors.invalidSelection();
			}
			String body = receipt.substring(0, dot);
			if (!MessageDigest.isEqual(sign(body).getBytes(StandardCharsets.US_ASCII),
					receipt.substring(dot + 1).getBytes(StandardCharsets.US_ASCII))) {
				throw ReadingErrors.invalidSelection();
			}
			JsonNode packet = json.readTree(Base64.getUrlDecoder().decode(body));
			if (packet.get("user").asLong() != userId || packet.get("notebook").asLong() != notebookId
					|| !purpose.equals(packet.get("purpose").asString())
					|| packet.get("expires").asLong() < clock.instant().getEpochSecond()) {
				throw ReadingErrors.invalidSelection();
			}
			return json.treeToValue(packet.get("value"), type);
		}
		catch (JacksonException | IllegalArgumentException | NullPointerException ex) {
			throw ReadingErrors.invalidSelection();
		}
	}

	private String sign(String body) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(key, "HmacSHA256"));
			return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.US_ASCII)));
		}
		catch (GeneralSecurityException ex) {
			throw new IllegalStateException(ex);
		}
	}

}
