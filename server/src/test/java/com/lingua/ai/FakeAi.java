package com.lingua.ai;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Function;

import org.springframework.boot.test.context.TestComponent;
import org.springframework.context.annotation.Primary;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/** Answers with prepared JSON and remembers what it was asked. */
@TestComponent
@Primary
public class FakeAi implements AiClient {

	private final JsonMapper json;

	private final Map<String, Function<AiRequest<?>, String>> answers = new ConcurrentHashMap<>();

	private final List<AiRequest<?>> requests = new CopyOnWriteArrayList<>();

	FakeAi(JsonMapper json) {
		this.json = json;
	}

	public void reset() {
		answers.clear();
		requests.clear();
	}

	public static AiException unavailable() {
		return AiException.unavailable();
	}

	public static AiException quotaExceeded() {
		return AiException.quotaExceeded();
	}

	public void answer(String operation, Function<AiRequest<?>, String> answer) {
		answers.put(operation, answer);
	}

	public List<String> operations() {
		return requests.stream().map(AiRequest::operation).toList();
	}

	/** The models of the calls so far, in order. */
	public List<String> models() {
		return requests.stream().map(AiRequest::model).toList();
	}

	/** The data sent with the last call, as JSON. */
	public String lastInput(String operation) {
		return requests.stream()
			.filter(request -> request.operation().equals(operation))
			.reduce((first, second) -> second)
			.map(request -> json.writeValueAsString(request.input()))
			.orElseThrow();
	}

	@Override
	public <T> T generate(AiRequest<T> request) {
		requests.add(request);
		String answer = answers.get(request.operation()).apply(request);
		try {
			return json.readValue(answer, request.type());
		}
		catch (JacksonException ex) {
			throw AiException.invalidResponse();
		}
	}

}
