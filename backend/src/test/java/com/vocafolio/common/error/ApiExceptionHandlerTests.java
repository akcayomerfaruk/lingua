package com.vocafolio.common.error;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@WebMvcTest(controllers = ApiExceptionHandlerTests.FailingController.class)
// Error bodies only; the security filters are covered by AuthenticationTests.
@AutoConfigureMockMvc(addFilters = false)
@Import(ApiExceptionHandlerTests.FailingController.class)
class ApiExceptionHandlerTests {

	@Autowired
	MockMvc mvc;

	@Test
	void apiExceptionKeepsItsStatusCodeAndEntryId() throws Exception {
		mvc.perform(get("/test/conflict"))
			.andExpect(status().isConflict())
			.andExpect(content().json("""
					{"detail": {"code": "stale_session", "message": "Session changed", "entry_id": 7}}
					"""));
	}

	@Test
	void entryIdIsOmittedWhenAbsent() throws Exception {
		mvc.perform(get("/test/missing"))
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.detail.code").value("word_not_found"))
			.andExpect(jsonPath("$.detail.entry_id").doesNotExist());
	}

	@Test
	void invalidFieldIsNamedInTheMessage() throws Exception {
		mvc.perform(post("/test/items").contentType(MediaType.APPLICATION_JSON).content("{\"name\": \" \"}"))
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.detail.code").value("validation_error"))
			.andExpect(jsonPath("$.detail.message").value(startsWith("name: ")));
	}

	@Test
	void malformedJsonIsABadRequest() throws Exception {
		mvc.perform(post("/test/items").contentType(MediaType.APPLICATION_JSON).content("{"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.detail.code").value("bad_request"));
	}

	@Test
	void unknownPathIsNotFound() throws Exception {
		mvc.perform(get("/no-such-path"))
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.detail.code").value("not_found"));
	}

	@Test
	void unexpectedExceptionDoesNotLeakItsMessage() throws Exception {
		mvc.perform(get("/test/crash"))
			.andExpect(status().isInternalServerError())
			.andExpect(jsonPath("$.detail.code").value("internal_error"))
			.andExpect(content().string(not(containsString("secret"))));
	}

	@RestController
	static class FailingController {

		@GetMapping("/test/conflict")
		void conflict() {
			throw new ApiException(HttpStatus.CONFLICT, "stale_session", "Session changed", 7L);
		}

		@GetMapping("/test/missing")
		void missing() {
			throw new ApiException(HttpStatus.NOT_FOUND, "word_not_found", "Word not found");
		}

		@GetMapping("/test/crash")
		void crash() {
			throw new IllegalStateException("secret");
		}

		@PostMapping("/test/items")
		void create(@Valid @RequestBody Item item) {
		}

	}

	record Item(@NotBlank String name) {
	}

}
