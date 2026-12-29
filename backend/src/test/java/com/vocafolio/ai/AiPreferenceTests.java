package com.vocafolio.ai;

import static com.vocafolio.ApiAssertions.assertError;
import static com.vocafolio.ApiAssertions.read;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import com.vocafolio.BrowserClient;
import com.vocafolio.TestcontainersConfiguration;
import com.vocafolio.entry.EntryClient;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "vocafolio.notebooks.cleanup-cron=-")
@Import({ TestcontainersConfiguration.class, FakeAi.class })
class AiPreferenceTests {

	@LocalServerPort
	int port;

	@Autowired
	FakeAi ai;

	@Autowired
	JdbcClient jdbc;

	@BeforeEach
	void resetAi() {
		ai.reset();
		ai.answer("suggest_topic", request -> "{\"description\": \"Geçmiş zaman anlatımı.\", \"level\": \"A2\"}");
	}

	@Test
	void theChosenModelIsUsedUntilARequestNamesAnother() throws Exception {
		var user = EntryClient.withNewNotebook(port);
		var offered = user.browser.get("/api/ai/models");
		String defaultModel = read(offered, "$.default_model");
		List<String> models = read(offered, "$.models");
		assertThat(models).startsWith(defaultModel).doesNotHaveDuplicates();
		assertThat(read(offered, "$.selected_model").toString()).isEqualTo(defaultModel);
		String other = models.get(1);

		var chosen = user.browser.put("/api/ai/models/selected", "{\"model\": \"" + other + "\"}");
		assertThat(chosen.statusCode()).as(chosen.body()).isEqualTo(200);
		assertThat(read(chosen, "$.selected_model").toString()).isEqualTo(other);
		assertThat(read(user.browser.get("/api/ai/models"), "$.selected_model").toString()).isEqualTo(other);

		var suggested = user.post("/topics/suggest", "{\"title\": \"Passato prossimo\"}");
		assertThat(read(suggested, "$.model").toString()).isEqualTo(other);
		assertThat(ai.models()).containsExactly(other);
	}

	@Test
	void theLiveModelIsChosenApartFromTheOthers() throws Exception {
		var user = BrowserClient.withNewUser(port);
		var offered = user.get("/api/ai/models");
		String live = read(offered, "$.selected_live_model");
		assertThat(this.<List<String>>json(offered, "$.live_models")).startsWith(live);

		var chosen = user.put("/api/ai/models/selected-live", "{\"model\": \"" + live + "\"}");
		assertThat(chosen.statusCode()).as(chosen.body()).isEqualTo(200);
		assertThat(read(chosen, "$.selected_model").toString()).isEqualTo(read(offered, "$.selected_model"));
		String text = read(offered, "$.default_model");
		assertError(user.put("/api/ai/models/selected-live", "{\"model\": \"" + text + "\"}"), 422, "model_not_found");
	}

	private <T> T json(java.net.http.HttpResponse<String> response, String path) {
		return read(response, path);
	}

	@Test
	void eachUserHasTheirOwnChoice() throws Exception {
		var first = BrowserClient.withNewUser(port);
		var second = BrowserClient.withNewUser(port);
		var offered = first.get("/api/ai/models");
		List<String> models = read(offered, "$.models");
		first.put("/api/ai/models/selected", "{\"model\": \"" + models.getLast() + "\"}");

		assertThat(read(second.get("/api/ai/models"), "$.selected_model").toString())
			.isEqualTo(read(offered, "$.default_model"));
	}

	@Test
	void unknownModelsAreRefusedAndARetiredChoiceFallsBackToTheDefault() throws Exception {
		var user = BrowserClient.withNewUser(port);
		assertError(user.put("/api/ai/models/selected", "{\"model\": \"gemini-unknown\"}"), 422, "model_not_found");
		assertError(user.put("/api/ai/models/selected", "{\"model\": \"\"}"), 422, "validation_error");

		var offered = user.get("/api/ai/models");
		List<String> models = read(offered, "$.models");
		user.put("/api/ai/models/selected", "{\"model\": \"" + models.getLast() + "\"}");
		// The newest user is this one; the server no longer offers the model they chose.
		jdbc.sql("update ai_preferences set text_model = 'gemini-retired' where user_id = (select max(id) from users)")
			.update();
		assertThat(read(user.get("/api/ai/models"), "$.selected_model").toString())
			.isEqualTo(read(offered, "$.default_model"));
	}

	@Test
	void modelsNeedSignIn() throws Exception {
		var stranger = new BrowserClient(port);
		stranger.get("/api/auth/csrf");
		assertError(stranger.get("/api/ai/models"), 401, "unauthenticated");
		assertError(stranger.put("/api/ai/models/selected", "{\"model\": \"x\"}"), 401, "unauthenticated");
	}

}
