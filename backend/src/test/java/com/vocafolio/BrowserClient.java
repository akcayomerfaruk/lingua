package com.vocafolio;

import java.io.IOException;
import java.net.HttpCookie;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/** Talks to the running server the way the browser app will: keeps cookies, echoes the CSRF token. */
public class BrowserClient {

	private final HttpClient http = HttpClient.newHttpClient();

	private final String baseUrl;

	public final Map<String, String> cookies = new LinkedHashMap<>();

	public BrowserClient(int port) {
		this.baseUrl = "http://127.0.0.1:" + port;
	}

	/** A browser in which a new user has just registered. */
	public static BrowserClient withNewUser(int port) throws IOException, InterruptedException {
		return withNewUser(port, "UTC");
	}

	public static BrowserClient withNewUser(int port, String timeZone) throws IOException, InterruptedException {
		var client = new BrowserClient(port);
		client.get("/api/auth/csrf");
		var response = client.post("/api/auth/register", """
				{"email": "user-%s@example.com", "password": "correct horse battery", "time_zone": "%s"}"""
			.formatted(UUID.randomUUID(), timeZone));
		if (response.statusCode() != 201) {
			throw new IllegalStateException("Registration failed: " + response.body());
		}
		return client;
	}

	public HttpResponse<String> get(String path) throws IOException, InterruptedException {
		return send(request(path).GET());
	}

	public HttpResponse<String> post(String path, String json) throws IOException, InterruptedException {
		return write("POST", path, json);
	}

	public HttpResponse<String> put(String path, String json) throws IOException, InterruptedException {
		return write("PUT", path, json);
	}

	public HttpResponse<String> delete(String path) throws IOException, InterruptedException {
		return write("DELETE", path, "");
	}

	private HttpResponse<String> write(String method, String path, String json)
			throws IOException, InterruptedException {
		var request = request(path).method(method, BodyPublishers.ofString(json))
			.header("Content-Type", "application/json");
		if (cookies.containsKey("XSRF-TOKEN")) {
			request.header("X-XSRF-TOKEN", cookies.get("XSRF-TOKEN"));
		}
		return send(request);
	}

	public HttpResponse<String> postWithoutCsrfHeader(String path, String json)
			throws IOException, InterruptedException {
		return send(request(path).POST(BodyPublishers.ofString(json)).header("Content-Type", "application/json"));
	}

	public HttpResponse<byte[]> getBytes(String path) throws IOException, InterruptedException {
		return http.send(request(path).GET().build(), BodyHandlers.ofByteArray());
	}

	/** Uploads a file as the whole request body. */
	public HttpResponse<String> upload(String path, String type, byte[] file, Map<String, String> headers)
			throws IOException, InterruptedException {
		var request = request(path).POST(BodyPublishers.ofByteArray(file))
			.header("Content-Type", type)
			.header("X-XSRF-TOKEN", cookies.get("XSRF-TOKEN"));
		headers.forEach(request::header);
		return send(request);
	}

	private HttpRequest.Builder request(String path) {
		var request = HttpRequest.newBuilder(URI.create(baseUrl + path));
		if (!cookies.isEmpty()) {
			request.header("Cookie",
					cookies.entrySet()
						.stream()
						.map(cookie -> cookie.getKey() + "=" + cookie.getValue())
						.collect(Collectors.joining("; ")));
		}
		return request;
	}

	private HttpResponse<String> send(HttpRequest.Builder request) throws IOException, InterruptedException {
		var response = http.send(request.build(), BodyHandlers.ofString());
		for (String header : response.headers().allValues("Set-Cookie")) {
			HttpCookie cookie = HttpCookie.parse(header).getFirst();
			if (cookie.getMaxAge() == 0 || cookie.getValue().isEmpty()) {
				cookies.remove(cookie.getName());
			}
			else {
				cookies.put(cookie.getName(), cookie.getValue());
			}
		}
		return response;
	}

}
