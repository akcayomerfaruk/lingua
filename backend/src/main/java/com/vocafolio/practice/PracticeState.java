package com.vocafolio.practice;

import java.util.ArrayList;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * The content of a session, stored as one JSON value; fields unknown here are
 * ignored.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
class PracticeState {

	/** Empty when a learner's own text is assessed without a level. */
	public String level = "";

	public String topic = "";

	public String writingFormat;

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

	public String draft = "";

	public List<Message> messages = List.of();

	public Assignment assignment;

	public Feedback feedback;

	/** The latest assessments, oldest first. */
	public List<Version> versions = List.of();

	public Integer evaluationCount;

	public String hint;

	/** The model of the live conversation; {@link #activeModel} is the one that analysed it. */
	public String liveModel;

	/** Roughly how long the learner spoke, as the browser measured it. */
	public Integer speakingDurationMs;

	/** The text to read aloud, in shadowing and pronunciation. */
	public Material material;

	/** What to listen for: sounds, stress or rhythm. */
	public String soundFocus;

	/** An expression to practise. */
	public String soundTarget;

	public String activeModel;

	@JsonInclude(JsonInclude.Include.NON_NULL)
	record WordContext(String term, String meaning) {
	}

	@JsonInclude(JsonInclude.Include.NON_NULL)
	record TopicContext(String title, String description) {
	}

	/**
	 * Tasks of the oldest archived writings have a title, a prompt and requirements only.
	 * @param lengthRequirement the one of the requirements that is about the length, in tasks of earlier
	 * versions; now the length is given by the numbers alone
	 */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record Assignment(String title, String prompt, String audience, String purpose, List<String> guidingQuestions,
			List<String> requirements, Integer minWords, Integer maxWords, String lengthRequirement) {
	}

	/** @param focusNote missing for the learner's own text */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record Material(String title, String passage, String focusNote) {
	}

	record Version(String text, Feedback feedback) {
	}

	/**
	 * @param id missing in the oldest archived chats, see {@link ChatRules#withIds}
	 * @param clientId the request that sent a learner's message
	 * @param correction only in the oldest archived chats
	 * @param sequence the place in a live conversation; this and all that follow are for spoken messages only
	 * @param messageRevision raised when the browser or the learner changes the text
	 * @param transcriptStatus partial if the recognition of the sentence was cut off
	 * @param interrupted the learner may not have heard all of it
	 * @param originalText what was recognised before the learner corrected it
	 */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record Message(String id, String role, String text, String createdAt, List<Note> notes, String clientId,
			String model, String correction, Integer sequence, Integer messageRevision, String transcriptStatus,
			Boolean interrupted, Boolean edited, String originalText) {

		static final String USER = "user";

		static final String ASSISTANT = "assistant";

		static final String FINAL = "final";

		static final String PARTIAL = "partial";

		/** A typed message. */
		Message(String id, String role, String text, String createdAt, List<Note> notes, String clientId, String model,
				String correction) {
			this(id, role, text, createdAt, notes, clientId, model, correction, null, null, null, null, null, null);
		}

		boolean fromLearner() {
			return USER.equals(role) && text != null && !text.isBlank();
		}

		/** Half a recognised sentence shows nothing about what the learner can do. */
		boolean assessable() {
			return fromLearner() && !PARTIAL.equals(transcriptStatus);
		}

		Message withId(String id) {
			return new Message(id, role, text, createdAt, notes, clientId, model, correction, sequence, messageRevision,
					transcriptStatus, interrupted, edited, originalText);
		}

	}

	@JsonInclude(JsonInclude.Include.NON_NULL)
	record Note(String kind, String quote, String explanation, String suggestion) {
	}

	/** An assessment of a writing or a chat; fields the other kind does not have are null. */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record Feedback(String title, String summary, List<String> strengths, List<String> improvements, String revision,
			List<Requirement> requirements, List<Correction> corrections, String taskStatus, Integer wordCount,
			Boolean editoriallyReviewed, Boolean revisionNeedsReview, Boolean revisionWithheld,
			List<Evidence> evidence, String nextStep, String transcriptSnapshot, Integer messageCount,
			Boolean limitedSample) {
	}

	/**
	 * @param requirement missing for the length, unless the task has a sentence about it
	 * @param measurement only for the length, which the server checks itself
	 */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record Requirement(String requirement, String status, String evidence, String explanation,
			Boolean verificationUncertain, Measurement measurement) {

		static final String MET = "met";

		static final String MISSING = "missing";

		static final String UNCERTAIN = "uncertain";

	}

	record Measurement(int count, int min, int max) {
	}

	record Correction(String quote, String suggestion, String explanation, String kind) {
	}

	record Evidence(String messageId, String quote, String explanation, String suggestion, String kind) {
	}

	private static final int KEPT_VERSIONS = 10;

	/** @param milliseconds measured for the whole conversation; an older, smaller number changes nothing */
	void spokenFor(Integer milliseconds) {
		if (milliseconds != null && (speakingDurationMs == null || milliseconds > speakingDurationMs)) {
			speakingDurationMs = milliseconds;
		}
	}

	void addVersion(String text, Feedback assessed) {
		feedback = assessed;
		List<Version> all = new ArrayList<>(versions);
		all.add(new Version(text, assessed));
		versions = List.copyOf(all.subList(Math.max(0, all.size() - KEPT_VERSIONS), all.size()));
	}

}
