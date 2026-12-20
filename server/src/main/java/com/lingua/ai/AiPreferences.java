package com.lingua.ai;

import java.time.Clock;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

import com.lingua.common.error.ApiException;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** The text model each user chose; without a choice the server's default model is used. */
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

	/** A choice that is no longer offered is ignored, so it never blocks the AI features. */
	Optional<String> chosen(Long userId) {
		return jdbc.sql("select text_model from ai_preferences where user_id = ?")
			.param(userId)
			.query(String.class)
			.optional()
			.filter(catalog()::contains);
	}

	void choose(Long userId, String model) {
		if (!catalog().contains(model)) {
			throw unknownModel();
		}
		jdbc.sql("""
				insert into ai_preferences (user_id, text_model, updated_at) values (:userId, :model, :now)
				on conflict (user_id) do update set text_model = excluded.text_model, updated_at = excluded.updated_at""")
			.param("userId", userId)
			.param("model", model)
			.param("now", clock.instant().atOffset(ZoneOffset.UTC))
			.update();
	}

	private static ApiException unknownModel() {
		return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "model_not_found", "Unknown AI model");
	}

}
