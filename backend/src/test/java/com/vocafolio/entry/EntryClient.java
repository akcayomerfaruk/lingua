package com.vocafolio.entry;

import static com.vocafolio.ApiAssertions.read;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.util.List;

import com.vocafolio.BrowserClient;

/** A signed-in user working in one Italian notebook with Turkish as native and English as helper language. */
public class EntryClient {

	public final BrowserClient browser;

	public final String notebook;

	private EntryClient(BrowserClient browser, String notebook) {
		this.browser = browser;
		this.notebook = notebook;
	}

	public static EntryClient withNewNotebook(int port) throws Exception {
		return withNewNotebook(BrowserClient.withNewUser(port), "it");
	}

	public static EntryClient withNewNotebook(BrowserClient browser, String targetLanguage) throws Exception {
		var created = browser.post("/api/notebooks", """
				{"target_language": "%s", "native_language": "tr", "helper_languages": ["en"]}"""
			.formatted(targetLanguage));
		assertThat(created.statusCode()).isEqualTo(201);
		return new EntryClient(browser, "/api/notebooks/" + read(created, "$.id"));
	}

	/** A notebook the browser's user created in another way. */
	public static EntryClient forNotebook(BrowserClient browser, Object notebookId) {
		return new EntryClient(browser, "/api/notebooks/" + notebookId);
	}

	public HttpResponse<String> get(String path) throws Exception {
		return browser.get(notebook + path);
	}

	public HttpResponse<String> post(String path, String json) throws Exception {
		return browser.post(notebook + path, json);
	}

	public HttpResponse<String> put(String path, String json) throws Exception {
		return browser.put(notebook + path, json);
	}

	public HttpResponse<String> delete(String path) throws Exception {
		return browser.delete(notebook + path);
	}

	public int label(String scope, String name) throws Exception {
		var created = post("/labels?scope=" + scope, "{\"name\": \"" + name + "\"}");
		assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
		return read(created, "$.id");
	}

	/** {@code extra} is more JSON fields, for example {@code "\"level\": \"A1\""}. */
	public int word(String term, String meaning, String extra, Integer... labelIds) throws Exception {
		var created = post("/words", wordJson(term, meaning, extra, labelIds));
		assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
		return read(created, "$.id");
	}

	public int word(String term, String meaning) throws Exception {
		return word(term, meaning, "");
	}

	public static String wordJson(String term, String meaning, String extra, Integer... labelIds) {
		return """
				{"term": "%s", "lexical_kind": "word", "meanings": {"tr": "%s"}, "label_ids": %s%s}"""
			.formatted(term, meaning, List.of(labelIds), extra.isEmpty() ? "" : ", " + extra);
	}

	public List<String> terms(String query) throws Exception {
		return read(get("/words?" + query), "$.items[*].term");
	}

}
