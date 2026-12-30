package com.vocafolio.ai;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.vocafolio.common.WavAudio;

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

	private final List<SpeechRequest> spoken = new CopyOnWriteArrayList<>();

	private final List<LiveRequest> live = new CopyOnWriteArrayList<>();

	private volatile Function<String, Integer> voice = text -> 1;

	FakeAi(JsonMapper json) {
		this.json = json;
	}

	public void reset() {
		answers.clear();
		requests.clear();
		spoken.clear();
		live.clear();
		voice = text -> 1;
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

	/** How many seconds it takes to read a text aloud; one second without an answer here. */
	public void speakFor(Function<String, Integer> seconds) {
		voice = seconds;
	}

	/** The texts read aloud so far, in order. */
	public List<String> spoken() {
		return spoken.stream().map(SpeechRequest::text).toList();
	}

	public List<String> voices() {
		return spoken.stream().map(SpeechRequest::model).toList();
	}

	/** The live conversations opened so far, in order. */
	public List<LiveRequest> live() {
		return List.copyOf(live);
	}

	public byte[] lastRecording(String operation) {
		return requests.stream()
			.filter(request -> request.operation().equals(operation))
			.reduce((first, second) -> second)
			.map(AiRequest::recording)
			.orElseThrow();
	}

	/** A quiet tone, so that a player and a loudness check have something to work with. */
	public static WavAudio tone(int seconds) {
		byte[] samples = new byte[seconds * 48000];
		for (int i = 0; i < samples.length / 2; i++) {
			short sample = (short) (8000 * Math.sin(2 * Math.PI * 220 * i / 24000));
			samples[2 * i] = (byte) sample;
			samples[2 * i + 1] = (byte) (sample >> 8);
		}
		return new WavAudio(24000, samples);
	}

	/** The prepared JSON gives a number for every question; the call is remembered like any other. */
	@Override
	@SuppressWarnings("unchecked")
	public Map<String, Double> decide(DecisionRequest request) {
		Map<String, Number> answers = generate(new AiRequest<>(request.operation(), "decisions", "",
				Map.of("input", request.input(), "questions", request.questions()), Map.of(), Map.class, request.timeout()));
		return answers.entrySet().stream().collect(Collectors.toMap(Map.Entry::getKey, answer -> answer.getValue().doubleValue()));
	}

	@Override
	public String liveToken(LiveRequest request) {
		live.add(request);
		return "auth_tokens/" + live.size();
	}

	@Override
	public WavAudio speak(SpeechRequest request) {
		spoken.add(request);
		return tone(voice.apply(request.text()));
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
