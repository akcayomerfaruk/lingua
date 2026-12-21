package com.lingua.listening;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * The content of a listening, stored as one JSON value. The field names are the Python version's,
 * so its listenings can be copied as they are; fields unknown here are ignored.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
class ListeningState {

	/** Empty for a learner's own text. */
	public String level = "";

	public String topic = "";

	public String inputMaterial = "";

	/** The languages by name, as the AI is told. */
	@JsonProperty("target")
	public String targetLanguage;

	@JsonProperty("native")
	public String nativeLanguage;

	public List<String> words = List.of();

	public List<WordContext> wordContext = List.of();

	public List<String> topics = List.of();

	public List<TopicContext> topicContext = List.of();

	public String listeningTitle = "";

	public Options listeningOptions;

	public Material material;

	/** The text of a long listening is read aloud before its questions are written. */
	public Boolean listeningQuestionsPending;

	/** Set when the audio is clearly shorter or longer than asked for. */
	public DurationCheck listeningDurationCheck;

	/** The checked questions by their index. */
	public Map<Integer, Check> listeningChecks;

	/** One result per question, once all are checked. */
	public List<Check> results;

	public List<Integer> selections;

	public Double audioPosition;

	public Double audioSpeed;

	public String activeModel;

	public String audioModel;

	@JsonInclude(JsonInclude.Include.NON_NULL)
	record WordContext(String term, String meaning) {
	}

	@JsonInclude(JsonInclude.Include.NON_NULL)
	record TopicContext(String title, String description) {
	}

	record Options(int durationSeconds, String theme, String format) {
	}

	record DurationCheck(int target, int actual) {
	}

	record Check(int selected, boolean correct) {
	}

	record Material(String title, String passage, List<Question> questions) {
	}

	/** @param optionFeedback one remark per option; missing in the oldest listenings */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record Question(String question, List<String> options, Integer answer, String explanation, String evidence,
			List<String> optionFeedback) {

		Question withoutAnswer() {
			return new Question(question, options, null, null, null, null);
		}

	}

	boolean questionsPending() {
		return Boolean.TRUE.equals(listeningQuestionsPending);
	}

	Check check(int question) {
		return listeningChecks == null ? null : listeningChecks.get(question);
	}

	void addCheck(int question, Check check) {
		listeningChecks = listeningChecks == null ? new TreeMap<>() : new TreeMap<>(listeningChecks);
		listeningChecks.put(question, check);
	}

	/** Takes the answers of unchecked questions out; only for a state that is not stored again. */
	void hideAnswers() {
		if (material == null || results != null) {
			return;
		}
		List<Question> shown = new ArrayList<>();
		for (int i = 0; i < material.questions().size(); i++) {
			Question question = material.questions().get(i);
			shown.add(check(i) == null ? question.withoutAnswer() : question);
		}
		material = new Material(material.title(), material.passage(), shown);
	}

}
