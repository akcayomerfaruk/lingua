package com.vocafolio.account;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;

import com.vocafolio.BrowserClient;
import com.vocafolio.TestcontainersConfiguration;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
class AuthenticationTests {

	private static final String PASSWORD = "correct horse battery";

	@LocalServerPort
	int port;

	@Autowired
	JdbcTemplate jdbc;

	BrowserClient browser;

	String email;

	@BeforeEach
	void openBrowser() throws Exception {
		browser = newBrowser();
		email = "user-" + UUID.randomUUID() + "@example.com";
	}

	@Test
	void registeringSignsTheUserIn() throws Exception {
		var registered = register(browser, email);

		assertThat(registered.statusCode()).isEqualTo(201);
		var me = browser.get("/api/auth/me");
		assertThat(me.statusCode()).isEqualTo(200);
		assertThat(me.body()).isEqualTo(registered.body())
			.contains("\"email\":\"" + email + "\"", "\"time_zone\":\"Europe/Istanbul\"");
	}

	@Test
	void passwordIsStoredHashedAndNeverReturned() throws Exception {
		var registered = register(browser, email);

		String hash = jdbc.queryForObject("select password_hash from users where email = ?", String.class, email);
		assertThat(hash).startsWith("{bcrypt}").doesNotContain(PASSWORD);
		assertThat(registered.body()).doesNotContain("password", PASSWORD, hash);
	}

	@Test
	void logoutEndsTheSessionOnTheServer() throws Exception {
		register(browser, email);
		String session = browser.cookies.get("SESSION");

		assertThat(browser.post("/api/auth/logout", "").statusCode()).isEqualTo(204);

		assertThat(browser.cookies).doesNotContainKey("SESSION");
		browser.cookies.put("SESSION", session);
		assertError(browser.get("/api/auth/me"), 401, "unauthenticated");
	}

	@Test
	void sessionFromBeforeThePackageWasRenamedStaysOpen() throws Exception {
		register(browser, email);
		String name = "com.lingua.account.AccountPrincipal";
		jdbc.update("""
				update spring_session_attributes set attribute_bytes = decode(replace(encode(attribute_bytes, 'hex'),
				encode('\\x0026'::bytea || convert_to(?, 'UTF8'), 'hex'),
				encode('\\x0023'::bytea || convert_to(?, 'UTF8'), 'hex')), 'hex')
				where session_primary_id = (select primary_id from spring_session where principal_name = ?)""",
				AccountPrincipal.class.getName(), name, email);
		assertThat(countSessionsNaming(name)).isOne();

		jdbc.execute(new ClassPathResource("db/migration/V16__rename_the_class_in_sessions.sql")
			.getContentAsString(StandardCharsets.UTF_8));

		assertThat(countSessionsNaming(name)).isZero();
		assertThat(browser.get("/api/auth/me").statusCode()).isEqualTo(200);
	}

	private Integer countSessionsNaming(String className) {
		return jdbc.queryForObject("""
				select count(*) from spring_session_attributes
				where position(convert_to(?, 'UTF8') in attribute_bytes) > 0""", Integer.class, className);
	}

	@Test
	void loginIgnoresEmailCase() throws Exception {
		register(browser, email);

		var other = newBrowser();
		assertThat(login(other, email.toUpperCase(Locale.ROOT), PASSWORD).statusCode()).isEqualTo(200);
		assertThat(other.get("/api/auth/me").statusCode()).isEqualTo(200);
	}

	@Test
	void wrongPasswordAndUnknownEmailLookTheSame() throws Exception {
		register(browser, email);

		var wrongPassword = login(newBrowser(), email, "not the password");
		var unknownEmail = login(newBrowser(), "nobody-" + email, PASSWORD);
		var tooLong = login(newBrowser(), email, "x".repeat(100));

		assertError(wrongPassword, 401, "invalid_credentials");
		assertThat(unknownEmail.statusCode()).isEqualTo(401);
		assertThat(unknownEmail.body()).isEqualTo(wrongPassword.body());
		assertThat(tooLong.statusCode()).isEqualTo(401);
		assertThat(tooLong.body()).isEqualTo(wrongPassword.body());
	}

	@Test
	void loginReplacesTheSessionIdAndCsrfToken() throws Exception {
		register(browser, email);
		String oldSession = browser.cookies.get("SESSION");
		String oldCsrf = browser.cookies.get("XSRF-TOKEN");

		assertThat(login(browser, email, PASSWORD).statusCode()).isEqualTo(200);

		assertThat(browser.cookies.get("SESSION")).isNotBlank().isNotEqualTo(oldSession);
		assertThat(browser.cookies.get("XSRF-TOKEN")).isNotBlank().isNotEqualTo(oldCsrf);
		// The new token works straight away, without another request to /csrf.
		assertThat(browser.post("/api/auth/logout", "").statusCode()).isEqualTo(204);
	}

	@Test
	void sessionCookieIsHiddenFromScripts() throws Exception {
		var registered = register(browser, email);

		assertThat(registered.headers().allValues("Set-Cookie")).filteredOn(header -> header.startsWith("SESSION="))
			.singleElement()
			.asString()
			.contains("HttpOnly", "SameSite=Lax", "Path=/");
	}

	@Test
	void writesWithoutACsrfTokenAreRefused() throws Exception {
		register(browser, email);

		assertError(browser.postWithoutCsrfHeader("/api/auth/logout", ""), 403, "csrf_invalid");
		assertError(browser.postWithoutCsrfHeader("/api/auth/login", "{}"), 403, "csrf_invalid");
		assertThat(browser.get("/api/auth/me").statusCode()).isEqualTo(200);
	}

	@Test
	void anonymousRequestsAreRefusedWithoutCreatingASession() throws Exception {
		assertError(browser.get("/api/auth/me"), 401, "unauthenticated");
		assertError(browser.get("/api/anything-else"), 401, "unauthenticated");
		assertThat(browser.cookies).doesNotContainKey("SESSION");
	}

	@Test
	void sameEmailInAnotherCaseIsTaken() throws Exception {
		register(browser, email);

		assertError(register(newBrowser(), email.toUpperCase(Locale.ROOT)), 409, "email_taken");
	}

	@Test
	void simultaneousRegistrationsCreateOneAccount() throws Exception {
		int attempts = 4;
		var barrier = new CyclicBarrier(attempts);
		List<Callable<Integer>> tasks = new ArrayList<>();
		for (int i = 0; i < attempts; i++) {
			var client = newBrowser();
			tasks.add(() -> {
				barrier.await();
				return register(client, email).statusCode();
			});
		}

		List<Integer> statuses = new ArrayList<>();
		try (var executor = Executors.newFixedThreadPool(attempts)) {
			for (var result : executor.invokeAll(tasks)) {
				statuses.add(result.get());
			}
		}

		assertThat(statuses).containsExactlyInAnyOrder(201, 409, 409, 409);
		assertThat(jdbc.queryForObject("select count(*) from users where email = ?", Integer.class, email)).isOne();
	}

	@Test
	void emailLongerThanSpringSessionsDefaultColumnCanSignIn() throws Exception {
		String domain = ("d".repeat(60) + ".").repeat(3) + "com";
		String longEmail = UUID.randomUUID() + "@" + domain;
		assertThat(longEmail.length()).isGreaterThan(100);

		assertThat(register(browser, longEmail).statusCode()).isEqualTo(201);
		assertThat(browser.get("/api/auth/me").statusCode()).isEqualTo(200);
	}

	@ParameterizedTest
	@CsvSource({ "not-an-email, long enough password, Europe/Istanbul, email",
			"a@example.com, short, Europe/Istanbul, password",
			"a@example.com, long enough password, Mars/Olympus, timeZone" })
	void invalidRegistrationNamesTheField(String email, String password, String timeZone, String field)
			throws Exception {
		var response = register(browser, email, password, timeZone);

		assertError(response, 422, "validation_error");
		assertThat(response.body()).contains("\"message\":\"" + field + ": ");
	}

	@Test
	void passwordLimitCountsBytesNotCharacters() throws Exception {
		assertError(register(browser, email, "ş".repeat(37), "UTC"), 422, "validation_error");
		assertThat(register(browser, email, "ş".repeat(36), "UTC").statusCode()).isEqualTo(201);
	}

	private BrowserClient newBrowser() throws Exception {
		var client = new BrowserClient(port);
		assertThat(client.get("/api/auth/csrf").statusCode()).isEqualTo(204);
		assertThat(client.cookies).containsKey("XSRF-TOKEN");
		return client;
	}

	private static HttpResponse<String> register(BrowserClient client, String email) throws Exception {
		return register(client, email, PASSWORD, "Europe/Istanbul");
	}

	private static HttpResponse<String> register(BrowserClient client, String email, String password, String timeZone)
			throws Exception {
		return client.post("/api/auth/register", """
				{"email": "%s", "password": "%s", "time_zone": "%s"}""".formatted(email, password, timeZone));
	}

	private static HttpResponse<String> login(BrowserClient client, String email, String password) throws Exception {
		return client.post("/api/auth/login", """
				{"email": "%s", "password": "%s"}""".formatted(email, password));
	}

	private static void assertError(HttpResponse<String> response, int status, String code) {
		assertThat(response.statusCode()).isEqualTo(status);
		assertThat(response.body()).startsWith("{\"detail\":{\"code\":\"" + code + "\"");
	}

}
