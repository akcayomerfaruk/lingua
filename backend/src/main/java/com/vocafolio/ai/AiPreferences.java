package com.vocafolio.ai;

import java.time.Clock;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

import com.vocafolio.common.error.ApiException;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** The text, voice and live models each user chose; without a choice the server's default is used. */
@Component
public class AiPreferences {

	private final JdbcClient jdbc;

	private final AiProperties properties;

	private final Clock clock;

	AiPreferences(JdbcClient jdbc, AiProperties properties, Clock clock) {
		this.jdbc = jdbc;
		this.properties = properties;
		this.clock = clock;
	}

	/** Every model a user may choose or a request may name; the default comes first. */
	List<String> catalog() {
		return Stream.concat(Stream.of(properties.defaultModel()), properties.models().stream()).distinct().toList();
	}

	String defaultModel() {
		return properties.defaultModel();
	}

	/** The model a request uses: the one it names, else the user's choice, else the default. */
	public String modelFor(Long userId, String requested) {
		if (requested != null) {
			if (!catalog().contains(requested)) {
				throw unknownModel();
			}
			return requested;
		}
		return chosen(userId).orElse(properties.defaultModel());
	}

	/** The voice models; the default comes first. */
	List<String> speechCatalog() {
		return properties.speechModels();
	}

	String speechModelFor(Long userId) {
		return stored(userId, "speech_model").filter(speechCatalog()::contains).orElse(speechCatalog().getFirst());
	}

	/** The models for live conversations; the default comes first. */
	List<String> liveCatalog() {
		return properties.liveModels();
	}

	String liveModelFor(Long userId) {
		return stored(userId, "live_model").filter(liveCatalog()::contains).orElse(liveCatalog().getFirst());
	}

	/** A choice that is no longer offered is ignored, so it never blocks the AI features. */
	Optional<String> chosen(Long userId) {
		return stored(userId, "text_model").filter(catalog()::contains);
	}

	void choose(Long userId, String model) {
		store(userId, "text_model", model, catalog());
	}

	void chooseSpeech(Long userId, String model) {
		store(userId, "speech_model", model, speechCatalog());
	}

	void chooseLive(Long userId, String model) {
		store(userId, "live_model", model, liveCatalog());
	}

	/** The column names come from this class only. */
	private Optional<String> stored(Long userId, String column) {
		return jdbc.sql("select " + column + " from ai_preferences where user_id = ? and " + column + " is not null")
			.param(userId)
			.query(String.class)
			.optional();
	}

	private void store(Long userId, String column, String model, List<String> offered) {
		if (!offered.contains(model)) {
			throw unknownModel();
		}
		jdbc.sql("""
				insert into ai_preferences (user_id, %1$s, updated_at) values (:userId, :model, :now)
				on conflict (user_id) do update set %1$s = excluded.%1$s, updated_at = excluded.updated_at"""
			.formatted(column))
			.param("userId", userId)
			.param("model", model)
			.param("now", clock.instant().atOffset(ZoneOffset.UTC))
			.update();
	}

	private static ApiException unknownModel() {
		return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "model_not_found", "Unknown AI model");
	}

}
