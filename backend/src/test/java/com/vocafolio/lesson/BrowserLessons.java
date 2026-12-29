package com.vocafolio.lesson;

import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import com.jayway.jsonpath.JsonPath;
import com.vocafolio.ai.AiRequest;
import com.vocafolio.ai.FakeAi;
import com.vocafolio.listening.BrowserListenings;
import com.vocafolio.practice.BrowserPractice;
import com.vocafolio.practice.BrowserSound;
import com.vocafolio.reading.BrowserReadings;
import com.vocafolio.suggestion.BrowserSuggestions;

import tools.jackson.databind.json.JsonMapper;

/** Lets the browser tests study, practise and get suggestions without the real AI, and skip to the next day. */
@TestConfiguration(proxyBeanMethods = false)
@Import({ FakeAi.class, BrowserLessons.Calendar.class })
public class BrowserLessons {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	/** A lesson about this word fails until another model is chosen. */
	private static final String WORD_WITHOUT_QUOTA = "quota";

	@Bean
	ApplicationRunner prepareAnswers(FakeAi ai) {
		return arguments -> {
			var lessons = new FakeLessons();
			lessons.answerWith(ai);
			BrowserSuggestions.answerWith(ai);
			BrowserReadings.answerWith(ai);
			BrowserPractice.answerWith(ai);
			BrowserListenings.answerWith(ai);
			BrowserSound.answerWith(ai);
			// Only the generated listening is too short; anything else is long enough to skip around in.
			ai.speakFor(text -> text.startsWith("Una giornata al mare") ? 1 : 4);
			ai.answer("write_lesson", request -> {
				if (WORD_WITHOUT_QUOTA.equals(read(request, "$.context.term")) && request.model().contains("3.8")) {
					throw FakeAi.quotaExceeded();
				}
				return lessons.lesson(6);
			});
			ai.answer("judge_answer", request -> {
				String answer = read(request, "$.answer");
				return answer.contains("unclear") ? UNCERTAIN
						: answer.contains("bu bir") ? OTHER_LANGUAGE : answer.contains("small slip") ? SMALL_MISTAKE : WRONG;
			});
			ai.answer("review_judgement", request -> "{\"valid\": true, \"issues\": []}");
			ai.answer("write_hint",
					request -> "{\"words\": [{\"meaning\": \"siyah\", \"word\": \"nero\"}], \"skeleton\": \"Who + ____ + which\"}");
		};
	}

	private static final String WRONG = """
			{"checks": {"meaning": "incomplete", "grammar": "correct", "focus": "met"},
			 "issues": [{"kind": "meaning", "severity": "error", "original": "gatto", "replacement": "gatto nero",
			             "explanation": "The colour is missing"}],
			 "verdict": "try_again", "explanation": "Black is missing", "corrected": "Il gatto nero",
			 "retry_hint": "Think of the colour",
			 "suggestions": [{"kind": "word", "name": "nero", "quote": "nero"},
			                 {"kind": "topic", "name": "Place of the adjective", "quote": "gatto nero"}]}""";

	private static final String SMALL_MISTAKE = """
			{"checks": {"language": "target", "meaning": "complete", "grammar": "incorrect", "focus": "met",
			            "mistake": "small"},
			 "issues": [{"kind": "grammar", "severity": "error", "original": "slip small", "replacement": "small slip",
			             "explanation": "The order is wrong"}],
			 "verdict": "try_again", "explanation": "", "corrected": "Il gatto dorme",
			 "retry_hint": "Look at the order"}""";

	private static final String OTHER_LANGUAGE = """
			{"checks": {"language": "other", "meaning": "uncertain", "grammar": "uncertain", "focus": "uncertain",
			            "mistake": "none"},
			 "issues": [], "verdict": "uncertain", "explanation": "", "corrected": "", "retry_hint": ""}""";

	private static final String UNCERTAIN = """
			{"checks": {"meaning": "uncertain", "grammar": "uncertain", "focus": "uncertain"}, "issues": [],
			 "verdict": "uncertain", "explanation": "", "corrected": "", "retry_hint": ""}""";

	private static String read(AiRequest<?> request, String path) {
		return JsonPath.read(JSON.writeValueAsString(request.input()), path);
	}

	@TestComponent
	@RestController
	static class Calendar {

		private final JdbcClient jdbc;

		Calendar(JdbcClient jdbc) {
			this.jdbc = jdbc;
		}

		/** Moves the planned reviews of a notebook one day closer. */
		@PostMapping("/api/test/notebooks/{id}/next-day")
		void nextDay(@PathVariable Long id) {
			for (String table : new String[] { "words", "topics" }) {
				jdbc.sql("update " + table + " set next_review_date = next_review_date - 1 where notebook_id = ?")
					.param(id)
					.update();
			}
		}

	}

}
