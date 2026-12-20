package com.lingua.account;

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
import java.util.stream.Collectors;

/** Talks to the running server the way the browser app will: keeps cookies, echoes the CSRF token. */
class BrowserClient {

	private final HttpClient http = HttpClient.newHttpClient();

	private final String baseUrl;

	final Map<String, String> cookies = new LinkedHashMap<>();

	BrowserClient(int port) {
		this.baseUrl = "http://127.0.0.1:" + port;
	}

	HttpResponse<String> get(String path) throws IOException, InterruptedException {
		return send(request(path).GET());
	}

	HttpResponse<String> post(String path, String json) throws IOException, InterruptedException {
		var request = request(path).POST(BodyPublishers.ofString(json)).header("Content-Type", "application/json");
		if (cookies.containsKey("XSRF-TOKEN")) {
			request.header("X-XSRF-TOKEN", cookies.get("XSRF-TOKEN"));
		}
		return send(request);
	}

	HttpResponse<String> postWithoutCsrfHeader(String path, String json) throws IOException, InterruptedException {
		return send(request(path).POST(BodyPublishers.ofString(json)).header("Content-Type", "application/json"));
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
