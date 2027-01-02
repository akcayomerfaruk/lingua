package com.vocafolio.lesson;

import static com.vocafolio.ApiAssertions.assertError;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;

import com.vocafolio.ApiAssertions;
import com.vocafolio.MutableClock;
import com.vocafolio.MutableClockConfiguration;
import com.vocafolio.TestcontainersConfiguration;
import com.vocafolio.ai.FakeAi;
import com.vocafolio.entry.EntryClient;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "vocafolio.notebooks.cleanup-cron=-")
@Import({ TestcontainersConfiguration.class, MutableClockConfiguration.class, FakeAi.class })
class LessonPlayTests {

	private static final String WRONG = """
			{"checks": {"meaning": "incomplete", "grammar": "correct", "focus": "met"},
			 "issues": [{"kind": "meaning", "severity": "error", "original": "gatto", "replacement": "gatto nero",
			             "explanation": "Renk eksik"}],
			 "verdict": "try_again", "explanation": "Siyah eksik", "corrected": "Il gatto nero",
			 "retry_hint": "Rengi düşün"}""";

	private static final String ALTERNATIVE = """
			{"checks": {"meaning": "complete", "grammar": "correct", "focus": "met"}, "issues": [],
			 "verdict": "valid_alternative", "explanation": "", "corrected": "", "retry_hint": ""}""";

	private static final String APPROVED = "{\"valid\": true, \"issues\": []}";

	@LocalServerPort
	int port;

	@Autowired
	FakeAi ai;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	MutableClock clock;

	final FakeLessons lessons = new FakeLessons();

	EntryClient user;

	int word;

	@BeforeEach
	void signUp() throws Exception {
		clock.set(Instant.parse("2026-03-10T10:00:00Z"));
		user = EntryClient.withNewNotebook(port);
		word = user.word("gatto", "kedi");
		lessons.answerWith(ai);
		ai.answer("judge_answer", request -> WRONG);
		ai.answer("review_judgement", request -> APPROVED);
	}

	@Test
	void tenRightAnswersFinishTheLessonOnce() throws Exception {
		var lesson = act(open(), "next");
		assertThat(this.<Object>json(lesson, "$.teaching")).isNull();
		for (int i = 0; i < 9; i++) {
			lesson = act(answerRight(lesson), "next");
		}
		assertThat(this.<String>json(lesson, "$.stage")).isEqualTo("write");
		assertThat(lesson.body()).doesNotContain("Write gatto");

		String lastAnswer = answerBody(lesson, UUID.randomUUID(), sentence(lesson));
		var finished = post(lesson, lastAnswer);

		assertThat(this.<Map<String, Object>>json(finished, "$")).containsEntry("completed", true)
			.containsEntry("stage", "write")
			.containsEntry("next_review_date", "2026-03-11");
		assertThat(this.<Map<String, Object>>json(finished, "$.progress")).containsEntry("arranged", 5)
			.containsEntry("written", 5)
			.containsEntry("recall_correct", 5)
			.containsEntry("mistakes", 0);
		assertThat(this.<String>json(user.get("/words/" + word), "$.learning_status")).isEqualTo("reviewing");
		assertThat(this.<Integer>json(user.get("/stats/daily"), "$[0].learned")).isEqualTo(1);
		assertThat(ai.operations()).containsExactly("write_lesson", "translate_back", "review_lesson");

		assertThat(post(lesson, lastAnswer).body()).as("the same request again").isEqualTo(finished.body());
		assertError(post(finished, body(finished, "restart")), 409, "invalid_action");
		var done = act(finished, "next");
		assertThat(this.<String>json(done, "$.stage")).isEqualTo("done");
		assertThat(this.<Object>json(done, "$.exercise")).isNull();
		assertError(post(done, body(done, "next")), 409, "invalid_action");
		assertThat(studyRecords()).isEqualTo(1);
	}

	@Test
	void restartRepeatsTheSameQuestionsWithoutMovingThePlan() throws Exception {
		var done = finish(act(open(), "next"));
		String firstAttempt = json(done, "$.attempt_id");

		var restarted = act(done, "restart");
		assertThat(this.<String>json(restarted, "$.stage")).isEqualTo("learn");
		assertThat(this.<String>json(restarted, "$.attempt_id")).isNotEqualTo(firstAttempt);
		var again = finish(act(restarted, "next"));

		assertThat(this.<String>json(again, "$.next_review_date")).isEqualTo("2026-03-11");
		assertThat(this.<String>json(user.get("/words/" + word), "$.learning_status")).isEqualTo("reviewing");
		assertThat(studyRecords()).isEqualTo(2);
		assertThat(ai.operations()).hasSize(3);

		// Questions that were worked on twice are not offered as new ones.
		assertThat(this.<Boolean>json(user.post("/lessons", "{\"word_id\": %d, \"new_attempt\": true}".formatted(word)),
				"$.exercises_ready")).isFalse();
	}

	@Test
	void firstMistakeGivesACueAndTheSecondTheAnswer() throws Exception {
		var question = act(open(), "next");

		var first = answer(question, wrongOrder(question));
		assertThat(this.<Map<String, Object>>json(first, "$.exercise.retry"))
			.isEqualTo(Map.of("hint", "Rengi düşün", "kind", "meaning", "right", List.of()));
		assertThat(this.<Object>json(first, "$.exercise.result")).isNull();
		assertThat(first.body()).doesNotContain("Siyah eksik", "Il gatto nero");

		var second = answer(first, wrongOrder(first));
		assertThat(this.<String>json(second, "$.exercise.result.expected")).isEqualTo("Il gatto nero");
		assertThat(this.<String>json(second, "$.exercise.result.judgement.explanation")).isEqualTo("Siyah eksik");
		assertThat(this.<Integer>json(second, "$.progress.mistakes")).isEqualTo(2);

		var replaced = act(second, "next");
		assertThat(this.<String>json(replaced, "$.exercise.translation"))
			.isNotEqualTo(json(second, "$.exercise.translation"));
		assertThat(this.<Integer>json(replaced, "$.progress.arranged")).isZero();
		assertThat(ai.lastInput("write_one_arrange")).contains(sentence(question));
		assertThat(this.<Integer>json(answerRight(replaced), "$.progress.arranged")).isEqualTo(1);
		assertThat(jdbc.sql("select count(*) from lesson_actions where judgement ->> 'verdict' = 'try_again' "
				+ "and exercise ->> 'translation' = ? and lesson_id = ?")
			.params(this.<String>json(question, "$.exercise.translation"), this.<Integer>json(question, "$.id"))
			.query(Integer.class)
			.single()).isEqualTo(2);
	}

	@Test
	void aHintPlacesTheNextWordWithoutTheAiAndRevealedQuestionsNeverCount() throws Exception {
		var question = act(open(), "next");
		List<String> tokens = json(question, "$.exercise.tokens");
		assertThat(this.<Integer>json(question, "$.exercise.hints_left")).isEqualTo(1);
		assertError(post(question, body(question, "hint").replaceFirst("}$", ", \"token_order\": [0, 0]}")), 422,
				"validation_error");

		var hinted = act(question, "hint");
		List<Integer> placed = json(hinted, "$.exercise.placed");
		assertThat(placed).extracting(tokens::get).containsExactly(sentence(question).split(" ")[0]);
		assertThat(this.<Integer>json(hinted, "$.exercise.hints_left")).isZero();
		assertThat(this.<Integer>json(hinted, "$.progress.hints_used")).isEqualTo(1);
		assertError(post(hinted, body(hinted, "hint")), 409, "invalid_action");
		assertThat(ai.operations()).hasSize(3);

		var revealed = act(hinted, "reveal");
		assertThat(this.<String>json(revealed, "$.exercise.revealed")).isEqualTo(sentence(question));
		assertError(post(revealed, answerBody(revealed, UUID.randomUUID(), sentence(question))), 409, "invalid_action");
		assertError(post(revealed, body(revealed, "hint")), 409, "invalid_action");

		var next = act(revealed, "next");
		assertThat(this.<Map<String, Object>>json(next, "$.progress")).containsEntry("arranged", 0)
			.containsEntry("answers_revealed", 1)
			.containsEntry("mistakes", 0);
		assertThat(this.<Object>json(next, "$.exercise.revealed")).isNull();
	}

	@Test
	void whenWritingAHintShowsThePartsAndOpensThoseAskedFor() throws Exception {
		var question = writing();
		String number = sentence(question).replaceAll("\\D", "");
		int calls = ai.operations().size();

		var parts = act(question, "hint");
		assertThat(this.<List<String>>json(parts, "$.exercise.hint.parts[*].meaning")).containsExactly("Ked-", "-edi",
				number);
		assertThat(this.<List<String>>json(parts, "$.exercise.hint.parts[*].text"))
			.as("closed parts are not given away, the gap is no secret")
			.containsExactly(null, "____", null);
		assertThat(this.<List<Boolean>>json(parts, "$.exercise.hint.parts[*].gap")).containsExactly(false, true, false);
		assertThat(this.<Integer>json(parts, "$.exercise.hints_left")).isEqualTo(1);
		for (int part : List.of(1, 3, -1)) {
			assertError(post(parts, openPart(parts, part)), 422, "validation_error");
		}

		var chosen = post(parts, openPart(parts, 2));
		assertThat(this.<List<String>>json(chosen, "$.exercise.hint.parts[*].text")).containsExactly(null, "____", number);
		assertThat(this.<Integer>json(chosen, "$.exercise.hints_left")).isZero();
		assertThat(this.<Integer>json(chosen, "$.progress.hints_used")).isEqualTo(1);
		assertThat(ai.operations()).as("the parts came with the sentence").hasSize(calls);
		assertError(post(chosen, openPart(chosen, 0)), 409, "invalid_action");
		assertThat(reload(chosen).body()).isEqualTo(chosen.body());
	}

	@Test
	void aSentenceWithoutPartsOffersNoHint() throws Exception {
		var question = writing();
		jdbc.sql("update lessons set exercises = exercises #- '{write,0,parts}' where id = ?")
			.param(this.<Integer>json(question, "$.id"))
			.update();

		assertThat(this.<Integer>json(reload(question), "$.exercise.hints_left")).isZero();
		assertError(post(question, body(question, "hint")), 409, "invalid_action");
	}

	@Test
	void aRightAnswerInOtherWordsAlsoShowsTheSentenceBehindTheQuestion() throws Exception {
		ai.answer("judge_answer", request -> ALTERNATIVE);
		var question = writing();
		var other = answer(question, "il gatto scrive");
		assertThat(ai.lastInput("judge_answer")).as("capital and final mark are not left to the judge")
			.contains("\"Il gatto scrive.\"");
		assertThat(this.<String>json(other, "$.exercise.result.answer")).isEqualTo("il gatto scrive");
		assertThat(this.<String>json(other, "$.exercise.result.another")).isEqualTo(sentence(question));

		assertThat(this.<String>json(answerRight(act(other, "next")), "$.exercise.result.another")).isEmpty();
	}

	private String openPart(HttpResponse<String> lesson, int part) {
		return body(lesson, "hint").replaceFirst("}$", ", \"part\": " + part + "}");
	}

	@Test
	void aQuestionSavedWithAnEarlierKindOfHintCanStillBeHelped() throws Exception {
		var question = writing();
		jdbc.sql("""
				update lessons set attempt = jsonb_set(attempt, '{question,help}',
				  '{"used": 2, "placed": [], "hint": {"words": [{"meaning": "kara", "word": "nero"}], "skeleton": "Kim"}}')
				where id = ?""").param(this.<Integer>json(question, "$.id")).update();

		assertThat(reload(question).body()).isEqualTo(question.body());
		assertThat(this.<List<String>>json(act(question, "hint"), "$.exercise.hint.parts[*].meaning")).hasSize(3);
	}

	@Test
	void aSmallMistakeBesideTheStudiedWordDoesNotHoldTheLessonUp() throws Exception {
		ai.answer("judge_answer", request -> """
				{"checks": {"language": "target", "meaning": "complete", "grammar": "incorrect", "focus": "met",
				            "mistake": "small"},
				 "issues": [{"kind": "grammar", "severity": "error", "original": "a b", "replacement": "b a",
				             "explanation": "Sıra yanlış"}],
				 "verdict": "try_again", "explanation": "", "corrected": "Il gatto nero", "retry_hint": "Sıraya bak"}""");
		var question = act(open(), "next");

		var first = answer(question, wrongOrder(question));
		assertThat(this.<Integer>json(first, "$.progress.arranged")).isZero();
		var second = answer(first, wrongOrder(first));

		assertThat(this.<String>json(second, "$.exercise.result.judgement.verdict")).isEqualTo("focus_correct");
		assertThat(this.<String>json(second, "$.exercise.result.expected")).isEqualTo("Il gatto nero");
		assertThat(this.<Map<String, Object>>json(second, "$.progress")).containsEntry("arranged", 1)
			.containsEntry("mistakes", 1);
		assertThat(ai.operations()).as("the next question is one of the prepared ones")
			.doesNotContain("write_one_arrange");
		assertThat(this.<Integer>json(act(second, "next"), "$.progress.arranged")).isEqualTo(1);
	}

	@Test
	void whatAMistakeShowsIsSuggestedForTheNotebookOnceTheQuestionIsDecided() throws Exception {
		user.word("Nero", "siyah", "");
		String suggested = "{\"kind\": \"%s\", \"name\": \"%s\", \"quote\": \"%s\"}";
		var question = act(open(), "next");
		for (List<String> refused : List.of(List.of("word", "gatto", "gatto"), List.of("word", "nero", "nero"),
				List.of("word", "cane", "cane"), List.of("word", "gat", "gat"),
				List.of("word", "felino", "Il gatto nero"))) {
			ai.answer("judge_answer", request -> withSuggestions(suggested.formatted(refused.toArray())));
			var decided = answer(answer(question, wrongOrder(question)), wrongOrder(question));
			List<Object> suggestions = json(decided, "$.exercise.result.judgement.suggestions");
			assertThat(suggestions).as(refused.toString()).isEmpty();
			question = act(decided, "next");
		}

		ai.answer("judge_answer", request -> withSuggestions(suggested.formatted("topic", "Tanımlık", "Il gatto") + ", "
				+ suggested.formatted("word", "Il", "Il gatto nero")));
		var first = answer(question, wrongOrder(question));
		assertThat(first.body()).as("the first mistake gives nothing away").doesNotContain("Tanımlık");
		assertThat(this.<List<Object>>json(answer(first, wrongOrder(first)), "$.exercise.result.judgement.suggestions"))
			.containsExactly(Map.of("kind", "topic", "name", "Tanımlık", "quote", "Il gatto"),
					Map.of("kind", "word", "name", "Il", "quote", "Il"));
	}

	@Test
	void theDailyLimitPausesTheLessonUntilThereAreCallsAgain() throws Exception {
		var question = writing();
		String attempt = json(question, "$.attempt_id");
		useUpCalls();
		assertError(post(question, answerBody(question, UUID.randomUUID(), "Bozza")), 429, "daily_ai_limit");
		assertThat(this.<String>json(reload(question), "$.pause.answer")).isEqualTo("Bozza");

		var resumed = again();
		assertThat(this.<String>json(resumed, "$.attempt_id")).isEqualTo(attempt);
		assertThat(this.<String>json(resumed, "$.stage")).isEqualTo("write");
		assertThat(this.<String>json(resumed, "$.exercise.id")).isEqualTo(json(question, "$.exercise.id"));

		// The exact sentence needs no AI, and what follows is kept as long as there are no calls.
		var next = act(answerRight(resumed), "next");
		assertThat(this.<String>json(next, "$.pause.answer")).as("the draft belonged to the last question").isEmpty();
		var kept = again();
		assertThat(this.<Integer>json(kept, "$.progress.written")).isEqualTo(1);

		clock.set(Instant.parse("2026-03-11T10:00:00Z"));
		kept = again();
		assertThat(this.<String>json(kept, "$.attempt_id")).as("the next day").isEqualTo(attempt);
		var going = act(answerRight(kept), "next");
		assertThat(this.<Object>json(going, "$.pause")).isNull();
		assertThat(this.<String>json(again(), "$.attempt_id")).as("a lesson that was simply left starts anew")
			.isNotEqualTo(attempt);
	}

	@Test
	void anotherErrorDoesNotPauseTheLesson() throws Exception {
		var question = writing();
		ai.answer("judge_answer", request -> {
			throw FakeAi.quotaExceeded();
		});
		assertThat(post(question, answerBody(question, UUID.randomUUID(), "Bozza")).statusCode()).isEqualTo(503);
		assertThat(this.<Object>json(reload(question), "$.pause")).isNull();
	}

	@Test
	void whatIsLeftOfTheDailyLimitIsToldWithEveryAnswerThatTookACall() throws Exception {
		assertThat(this.<Map<String, Object>>json(user.browser.get("/api/ai/usage"), "$"))
			.isEqualTo(Map.of("limit", 300, "left", 300));
		var opened = user.post("/lessons", "{\"word_id\": %d}".formatted(word));
		assertThat(opened.headers().firstValue("X-AI-Calls-Left")).hasValue("298");
		assertThat(act(opened, "next").headers().firstValue("X-AI-Calls-Left")).as("no call, nothing new").isEmpty();
		assertThat(this.<Integer>json(user.browser.get("/api/ai/usage"), "$.left")).isEqualTo(298);

		useUpCalls();
		var refused = user.post("/words/suggest", "{\"term\": \"cane\"}");
		assertError(refused, 429, "daily_ai_limit");
		assertThat(refused.headers().firstValue("X-AI-Calls-Left")).hasValue("0");
	}

	/** Opens the lesson like the picker does. */
	private HttpResponse<String> again() throws Exception {
		return ok(user.post("/lessons", "{\"word_id\": %d, \"new_attempt\": true}".formatted(word)));
	}

	private void useUpCalls() {
		jdbc.sql("""
				update ai_usage set calls = 300 where user_id =
				  (select n.user_id from words w join notebooks n on n.id = w.notebook_id where w.id = ?)""")
			.param(word)
			.update();
	}

	private static String withSuggestions(String suggestions) {
		return WRONG.strip().replaceFirst("}$", ", \"suggestions\": [" + suggestions + "]}");
	}

	@Test
	void anAnswerInTheNativeLanguageIsNeverRight() throws Exception {
		// Whatever the judge says about the meaning, the language comes first.
		ai.answer("judge_answer", request -> """
				{"checks": {"language": "other", "meaning": "complete", "grammar": "correct", "focus": "met",
				            "mistake": "none"},
				 "issues": [], "verdict": "correct", "explanation": "", "corrected": "", "retry_hint": ""}""");
		var question = act(open(), "next");
		for (int i = 0; i < 5; i++) {
			question = act(answerRight(question), "next");
		}
		int calls = ai.operations().size();

		var copied = answer(question, " " + this.<String>json(question, "$.exercise.translation").toLowerCase(Locale.ROOT) + " ! ");
		assertThat(this.<String>json(copied, "$.exercise.uncounted")).isEqualTo("other_language");
		assertThat(ai.operations()).as("a copy is recognised without the AI").hasSize(calls);

		var reworded = answer(copied, "Bu bir kedi cümlesi");
		assertThat(this.<String>json(reworded, "$.exercise.uncounted")).isEqualTo("other_language");
		assertThat(ai.operations()).hasSize(calls + 1).endsWith("judge_answer");
		assertThat(this.<Map<String, Object>>json(reworded, "$.progress")).containsEntry("written", 0)
			.containsEntry("mistakes", 0)
			.containsEntry("recall_attempts", 0);
		assertThat(this.<Integer>json(answerRight(reworded), "$.progress.written")).isEqualTo(1);
	}

	@Test
	void validAlternativeIsAccepted() throws Exception {
		ai.answer("judge_answer", request -> ALTERNATIVE);
		var question = act(open(), "next");

		var answered = answer(question, wrongOrder(question));

		assertThat(this.<String>json(answered, "$.exercise.result.judgement.verdict")).isEqualTo("valid_alternative");
		assertThat(this.<Integer>json(answered, "$.progress.arranged")).isEqualTo(1);
		assertThat(ai.operations()).doesNotContain("review_judgement");
	}

	@Test
	void unjustifiedCriticismIsJudgedAgain() throws Exception {
		var question = act(open(), "next");
		ai.answer("review_judgement", request -> {
			ai.answer("judge_answer", again -> ALTERNATIVE);
			return "{\"valid\": false, \"issues\": [\"The colour is not in the sentence\"]}";
		});

		var answered = answer(question, wrongOrder(question));

		assertThat(this.<Integer>json(answered, "$.progress.arranged")).isEqualTo(1);
		assertThat(ai.lastInput("review_judgement")).doesNotContain("reference");
		assertThat(ai.lastInput("judge_answer")).contains("The colour is not in the sentence");
	}

	@Test
	void contradictingJudgeCostsNothing() throws Exception {
		ai.answer("judge_answer", request -> WRONG.replace("try_again", "correct"));
		var question = act(open(), "next");

		var answered = answer(question, wrongOrder(question));

		assertThat(this.<String>json(answered, "$.exercise.uncounted")).isEqualTo("unclear");
		assertThat(this.<Integer>json(answered, "$.progress.mistakes")).isZero();
		assertThat(this.<Integer>json(answerRight(answered), "$.progress.arranged")).isEqualTo(1);
	}

	@Test
	void unreachableAiLeavesTheQuestionAsItWas() throws Exception {
		var question = act(open(), "next");
		ai.answer("judge_answer", request -> {
			throw FakeAi.unavailable();
		});

		assertError(post(question, answerBody(question, UUID.randomUUID(), wrongOrder(question))), 503,
				"provider_unavailable");

		assertThat(reload(question).body()).isEqualTo(question.body());
	}

	@Test
	void simultaneousAnswersCountOnce() throws Exception {
		var question = act(open(), "next");
		String right = sentence(question);

		var different = together(() -> post(question, answerBody(question, UUID.randomUUID(), right)));
		assertThat(different).extracting(HttpResponse::statusCode).containsExactlyInAnyOrder(200, 409);

		var next = act(reload(question), "next");
		String sameRequest = answerBody(next, UUID.randomUUID(), sentence(next));
		assertThat(together(() -> post(next, sameRequest))).extracting(HttpResponse::statusCode)
			.containsExactly(200, 200);
		assertThat(this.<Integer>json(reload(question), "$.progress.arranged")).isEqualTo(2);
	}

	@Test
	void impossibleRequestsAreRefused() throws Exception {
		var lesson = open();
		assertError(post(lesson, body(lesson, "answer")), 409, "invalid_action");
		var question = act(lesson, "next");
		assertError(post(lesson, body(lesson, "reveal")), 409, "stale_session");
		assertError(post(question, body(question, "next")), 409, "invalid_action");
		for (String order : List.of("[0, 1]", "[0, 1, 1]", "[0, 1, 3]")) {
			assertError(post(question, "{\"request_id\": \"%s\", \"version\": %d, \"action\": \"answer\", \"token_order\": %s}"
				.formatted(UUID.randomUUID(), this.<Integer>json(question, "$.version"), order)), 422,
					"validation_error");
		}
		assertError(post(question, "{\"action\": \"next\"}"), 422, "validation_error");
		assertError(EntryClient.withNewNotebook(port)
			.post("/lessons/" + this.<Integer>json(question, "$.id") + "/actions", body(question, "reveal")), 404,
				"lesson_not_found");
		assertThat(reload(question).body()).isEqualTo(question.body());
	}

	@Test
	void editDuringALessonAsksWhatToDoWithTheProgress() throws Exception {
		var lesson = act(answerRight(act(open(), "next")), "next");
		String attempt = json(lesson, "$.attempt_id");

		var refused = edit("erkek kedi", "");
		assertError(refused, 409, "study_progress_choice");
		assertThat(this.<Integer>json(refused, "$.detail.entry_id")).isEqualTo(word);
		assertThat(this.<String>json(user.get("/words/" + word), "$.meanings.tr")).isEqualTo("kedi");
		assertThat(edit("kedi", "\"phonetic\": \"ˈɡatto\"").statusCode()).isEqualTo(200);

		assertThat(edit("erkek kedi", "\"study_progress\": \"preserve\"").statusCode()).isEqualTo(200);
		assertError(post(lesson, body(lesson, "reveal")), 409, "lesson_refresh_required");
		var kept = open();
		assertThat(this.<String>json(kept, "$.stage")).isEqualTo("arrange");
		assertThat(this.<Integer>json(kept, "$.progress.arranged")).isEqualTo(1);
		assertThat(this.<String>json(kept, "$.attempt_id")).isEqualTo(attempt);

		assertThat(edit("kedi", "\"study_progress\": \"reset\"").statusCode()).isEqualTo(200);
		var reset = open();
		assertThat(this.<String>json(reset, "$.stage")).isEqualTo("learn");
		assertThat(this.<Integer>json(reset, "$.progress.arranged")).isZero();
		// Nothing to lose, so nothing to ask.
		assertThat(edit("erkek kedi", "").statusCode()).isEqualTo(200);
	}

	@Test
	void importReportsHalfFinishedLessonsAndSavesTheRest() throws Exception {
		act(open(), "next");
		int version = json(user.get("/words/" + word), "$.version");

		var imported = user.post("/words/import", """
				{"rows": [{"action": "replace", "replace_word_id": %d, "word": %s},
				          {"action": "create", "word": %s}]}""".formatted(word,
				EntryClient.wordJson("gatto", "erkek kedi", "\"version\": " + version),
				EntryClient.wordJson("cane", "köpek", "")));

		assertThat(imported.statusCode()).as(imported.body()).isEqualTo(200);
		assertThat(this.<List<String>>json(imported, "$.errors[*].code")).containsExactly("study_progress_choice");
		assertThat(user.terms("")).containsExactlyInAnyOrder("gatto", "cane");
		assertThat(this.<String>json(user.get("/words/" + word), "$.meanings.tr")).isEqualTo("kedi");
	}

	@Test
	void editWhileAnAnswerIsJudgedDropsTheAnswer() throws Exception {
		var question = act(open(), "next");
		ai.answer("judge_answer", request -> {
			try {
				assertThat(edit("erkek kedi", "\"study_progress\": \"preserve\"").statusCode()).isEqualTo(200);
			}
			catch (Exception ex) {
				throw new IllegalStateException(ex);
			}
			return ALTERNATIVE;
		});

		assertError(post(question, answerBody(question, UUID.randomUUID(), wrongOrder(question))), 409,
				"lesson_refresh_required");

		assertThat(this.<Integer>json(open(), "$.progress.arranged")).isZero();
	}

	@Test
	void lessonsFromBeforeThisVersionStartAtTheTeaching() throws Exception {
		var lesson = open();
		// The default value written by the migration.
		jdbc.sql("""
				update lessons set attempt = '{"stage": "learn", "arranged": 0, "written": 0, "mistakes": 0, "hints": 0,
				  "reveals": 0, "recallCorrect": 0, "recallAttempts": 0, "repeated": false, "question": null}'
				where id = ?""").param(this.<Integer>json(lesson, "$.id")).update();

		assertThat(reload(lesson).body()).isEqualTo(lesson.body());
		assertThat(this.<String>json(act(lesson, "next"), "$.stage")).isEqualTo("arrange");
	}

	@Test
	void questionsAnsweredBeforeThisVersionCanStillBeOpened() throws Exception {
		var question = act(open(), "next");
		question = answer(question, wrongOrder(question));
		jdbc.sql("""
				update lessons set attempt = jsonb_set(jsonb_set(attempt #- '{question,uncounted}' #- '{question,retry,right}',
				    '{question,unclear}', 'false'), '{question,hint}', '{"text": "Özne", "steps": ["Özne"], "note": ""}')
				where id = ?""").param(this.<Integer>json(question, "$.id")).update();

		assertThat(reload(question).body()).isEqualTo(question.body());
	}

	@Test
	void finishedLessonsAreListedWithWhatWasWritten() throws Exception {
		var lesson = act(open(), "next");
		for (int i = 0; i < 5; i++) {
			lesson = act(answerRight(lesson), "next");
		}
		String asked = json(lesson, "$.exercise.translation");
		lesson = answer(act(lesson, "hint"), "yanlış cevap");
		assertThat(historyIds("?kind=word")).as("not finished yet").isEmpty();
		var revealed = act(act(answerRight(lesson), "next"), "reveal");
		finish(act(revealed, "next"));

		assertThat(this.<Map<String, Object>>json(user.get("/lessons/history?kind=word"), "$.items[0]"))
			.containsEntry("name", "gatto")
			.containsEntry("entry_id", word)
			.containsEntry("mode", "learn")
			.containsEntry("occurred_at", "2026-03-10T10:00:00Z");
		int record = historyIds("?kind=word").getFirst();
		var detail = user.get("/lessons/history/" + record);
		assertThat(this.<Map<String, Object>>json(detail, "$")).containsEntry("name", "gatto")
			.containsEntry("recall_correct", 4)
			.containsEntry("recall_attempts", 6)
			.containsEntry("mistakes", 1)
			.containsEntry("hints_used", 1)
			.containsEntry("answers_revealed", 1);
		assertThat(this.<List<Object>>json(detail, "$.sentences")).as("only the writing part").hasSize(6);
		assertThat(this.<Map<String, Object>>json(detail, "$.sentences[0]"))
			.isEqualTo(Map.of("translation", asked, "answer", "yanlış cevap", "accepted", false, "correction",
					"Il gatto nero", "explanation", "Siyah eksik"));
		assertThat(this.<Map<String, Object>>json(detail, "$.sentences[1]")).containsEntry("accepted", true)
			.containsEntry("correction", "");

		assertThat(historyIds("?kind=topic")).isEmpty();
		assertThat(historyIds("?kind=word&search=GATT")).containsExactly(record);
		assertThat(historyIds("?kind=word&search=cane")).isEmpty();
		assertError(user.get("/lessons/history?kind=word&sort=random"), 400, "bad_request");

		var stranger = EntryClient.withNewNotebook(port);
		assertThat(this.<Integer>json(stranger.get("/lessons/history?kind=word"), "$.total")).isZero();
		assertError(stranger.get("/lessons/history/" + record), 404, "lesson_not_found");
		assertThat(stranger.browser.get(user.notebook + "/lessons/history?kind=word").statusCode()).isEqualTo(404);
		assertThat(stranger.browser.get(user.notebook + "/lessons/history/" + record).statusCode()).isEqualTo(404);

		assertThat(user.delete("/words/" + word).statusCode()).isEqualTo(204);
		assertThat(historyIds("?kind=word")).isEmpty();
		assertError(user.get("/lessons/history/" + record), 404, "lesson_not_found");
	}

	@Test
	void finishedTopicLessonShowsOnlyItsOwnAttempt() throws Exception {
		int topic = json(user.post("/topics",
				"{\"title\": \"Articoli\", \"description\": \"Tanımlıklar\", \"label_ids\": []}"), "$.id");
		finish(act(open(), "next"));
		var lesson = finish(act(ok(user.post("/lessons", "{\"topic_id\": " + topic + "}")), "next"));
		int first = historyIds("?kind=topic").getFirst();
		lesson = act(act(lesson, "restart"), "next");
		while (!this.<String>json(lesson, "$.stage").equals("write")) {
			lesson = act(answerRight(lesson), "next");
		}
		finish(act(act(lesson, "reveal"), "next"));
		int second = historyIds("?kind=topic").getFirst();

		assertThat(this.<Map<String, Object>>json(user.get("/lessons/history/" + first), "$")).containsEntry("name",
				"Articoli").containsEntry("answers_revealed", 0);
		assertThat(this.<List<Object>>json(user.get("/lessons/history/" + first), "$.sentences")).hasSize(5);
		assertThat(this.<Integer>json(user.get("/lessons/history/" + second), "$.answers_revealed")).isEqualTo(1);
		assertThat(this.<List<Object>>json(user.get("/lessons/history/" + second), "$.sentences")).hasSize(5);
	}

	@Test
	void historyIsPagedInBothOrders() throws Exception {
		var lesson = finish(act(open(), "next"));
		clock.set(Instant.parse("2026-03-11T10:00:00Z"));
		finish(act(act(lesson, "restart"), "next"));

		List<Integer> newest = historyIds("?kind=word");
		assertThat(newest).hasSize(2);
		assertThat(historyIds("?kind=word&sort=oldest")).isEqualTo(newest.reversed());
		assertThat(historyIds("?kind=word&page_size=1&page=2")).containsExactly(newest.getLast());
		assertThat(this.<Integer>json(user.get("/lessons/history?kind=word&page_size=1&page=9"), "$.page"))
			.as("a page past the last").isEqualTo(2);
		assertThat(this.<String>json(user.get("/lessons/history?kind=word"), "$.items[0].mode")).isEqualTo("review");
	}

	private List<Integer> historyIds(String query) throws Exception {
		return json(user.get("/lessons/history" + query), "$.items[*].id");
	}

	private HttpResponse<String> open() throws Exception {
		var response = user.post("/lessons", "{\"word_id\": " + word + "}");
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		return response;
	}

	/** The first question of the second part. */
	private HttpResponse<String> writing() throws Exception {
		var lesson = act(open(), "next");
		while (!this.<String>json(lesson, "$.stage").equals("write")) {
			lesson = act(answerRight(lesson), "next");
		}
		return lesson;
	}

	private HttpResponse<String> reload(HttpResponse<String> lesson) throws Exception {
		return user.get("/lessons/" + this.<Integer>json(lesson, "$.id"));
	}

	/** Answers everything from the question on the screen to the end. */
	private HttpResponse<String> finish(HttpResponse<String> lesson) throws Exception {
		while (!this.<String>json(lesson, "$.stage").equals("done")) {
			lesson = act(answerRight(lesson), "next");
		}
		return lesson;
	}

	private HttpResponse<String> act(HttpResponse<String> lesson, String action) throws Exception {
		return ok(post(lesson, body(lesson, action)));
	}

	private HttpResponse<String> answerRight(HttpResponse<String> lesson) throws Exception {
		return answer(lesson, sentence(lesson));
	}

	private HttpResponse<String> answer(HttpResponse<String> lesson, String answer) throws Exception {
		return ok(post(lesson, answerBody(lesson, UUID.randomUUID(), answer)));
	}

	private static HttpResponse<String> ok(HttpResponse<String> response) {
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		return response;
	}

	private HttpResponse<String> post(HttpResponse<String> lesson, String body) throws Exception {
		return user.post("/lessons/" + this.<Integer>json(lesson, "$.id") + "/actions", body);
	}

	private String body(HttpResponse<String> lesson, String action) {
		return "{\"request_id\": \"%s\", \"version\": %d, \"action\": \"%s\"}".formatted(UUID.randomUUID(),
				this.<Integer>json(lesson, "$.version"), action);
	}

	/** Sends the sentence both ways; the server uses the one that fits the stage. */
	private String answerBody(HttpResponse<String> lesson, UUID request, String answer) {
		List<String> tokens = json(lesson, "$.exercise.tokens");
		List<Integer> order = tokens.isEmpty() ? List.of()
				: List.of(answer.split(" ")).stream().map(tokens::indexOf).toList();
		return "{\"request_id\": \"%s\", \"version\": %d, \"action\": \"answer\", \"answer\": \"%s\", \"token_order\": %s}"
			.formatted(request, this.<Integer>json(lesson, "$.version"), answer, order);
	}

	/** See {@link FakeLessons}: the number in the translation names the sentence. */
	private String sentence(HttpResponse<String> lesson) {
		String stage = json(lesson, "$.stage");
		return (stage.equals("arrange") ? "Arrange" : "Write") + " gatto "
				+ this.<String>json(lesson, "$.exercise.translation").replace("Kedi ", "") + ".";
	}

	private String wrongOrder(HttpResponse<String> lesson) {
		List<String> words = new ArrayList<>(List.of(sentence(lesson).split(" ")));
		words.add(words.removeFirst());
		return String.join(" ", words);
	}

	private HttpResponse<String> edit(String meaning, String extra) throws Exception {
		int version = json(user.get("/words/" + word), "$.version");
		return user.put("/words/" + word, EntryClient.wordJson("gatto", meaning,
				"\"version\": " + version + (extra.isEmpty() ? "" : ", " + extra)));
	}

	private int studyRecords() {
		return jdbc.sql("select count(*) from study_records r join words w on w.uid = r.entry_uid where w.id = ?")
			.param(word)
			.query(Integer.class)
			.single();
	}

	private static List<HttpResponse<String>> together(Callable<HttpResponse<String>> request) throws Exception {
		var barrier = new CyclicBarrier(2);
		Callable<HttpResponse<String>> waiting = () -> {
			barrier.await();
			return request.call();
		};
		try (var executor = Executors.newFixedThreadPool(2)) {
			var first = executor.submit(waiting);
			var second = executor.submit(waiting);
			return List.of(first.get(), second.get());
		}
	}

	private <T> T json(HttpResponse<String> response, String path) {
		return ApiAssertions.read(response, path);
	}

}
