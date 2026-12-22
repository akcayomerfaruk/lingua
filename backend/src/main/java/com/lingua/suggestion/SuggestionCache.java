package com.lingua.suggestion;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JavaType;
import tools.jackson.databind.json.JsonMapper;

/**
 * Earlier AI answers to the same question, so asking again costs no quota. Each user has their own:
 * only the AI's answer is kept, never what the user saved.
 */
@Component
class SuggestionCache {

	/** Part of every key; raise it when a prompt changes, so older answers are no longer used. */
	static final String PROMPT_VERSION = "java-word-suggest-v1";

	private final JdbcClient jdbc;

	private final JsonMapper json;

	private final Clock clock;

	SuggestionCache(JdbcClient jdbc, JsonMapper json, Clock clock) {
		this.jdbc = jdbc;
		this.json = json;
		this.clock = clock;
	}

	/** Identifies a question; the parts are joined with a separator no field contains. */
	static String key(String... parts) {
		try {
			byte[] hash = MessageDigest.getInstance("SHA-256")
				.digest(String.join("\u001f", List.of(parts)).getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(hash);
		}
		catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException(ex);
		}
	}

	/** Case and spacing do not make another question. */
	static String normalize(String text) {
		return text == null ? "" : text.strip().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
	}

	<T> Optional<T> find(Long userId, String key, JavaType type) {
		return jdbc.sql("""
				update suggestion_cache set hits = hits + 1, last_used_at = :now
				where user_id = :userId and cache_key = :key returning payload::text""")
			.param("now", clock.instant().atOffset(ZoneOffset.UTC))
			.param("userId", userId)
			.param("key", key)
			.query(String.class)
			.optional()
			.flatMap(payload -> read(payload, type));
	}

	void save(Long userId, String key, Object answer) {
		jdbc.sql("""
				insert into suggestion_cache (user_id, cache_key, payload, created_at)
				values (:userId, :key, cast(:payload as jsonb), :now)
				on conflict (user_id, cache_key) do update set payload = excluded.payload, created_at = excluded.created_at""")
			.param("userId", userId)
			.param("key", key)
			.param("payload", json.writeValueAsString(answer))
			.param("now", clock.instant().atOffset(ZoneOffset.UTC))
			.update();
	}

	/** An entry that no longer fits the record is treated as missing and later replaced. */
	private <T> Optional<T> read(String payload, JavaType type) {
		try {
			return Optional.ofNullable(json.readValue(payload, type));
		}
		catch (JacksonException ex) {
			return Optional.empty();
		}
	}

	JavaType listOf(Class<?> type) {
		return json.getTypeFactory().constructCollectionType(List.class, type);
	}

	JavaType type(Class<?> type) {
		return json.constructType(type);
	}

}
