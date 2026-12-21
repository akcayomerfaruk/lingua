package com.lingua.practice;

import java.util.List;

import com.lingua.account.AccountPrincipal;
import com.lingua.reading.ReadingResponses;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Writing, chat, live speaking, shadowing and pronunciation. The paths are the Python version's under the notebook. */
@RestController
@RequestMapping("/api/notebooks/{notebookId}/practice")
class PracticeController {

	private final PracticeService practice;

	private final PracticeSessions sessions;

	private final PracticeHistory history;

	PracticeController(PracticeService practice, PracticeSessions sessions, PracticeHistory history) {
		this.practice = practice;
		this.sessions = sessions;
		this.history = history;
	}

	@PostMapping
	ResponseEntity<PracticeResponses.Session> create(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @Valid @RequestBody PracticeRequests.Create request) {
		return fresh(HttpStatus.CREATED, practice.create(user.getId(), notebookId, request));
	}

	/** Without a mode, all are listed together. */
	@GetMapping("/history-page")
	ResponseEntity<PracticeResponses.HistoryPage> history(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @RequestParam(defaultValue = "1") @Min(1) @Max(1_000_000) int page,
			@RequestParam(name = "page_size", defaultValue = "5") @Min(1) @Max(50) int pageSize,
			@RequestParam(defaultValue = "") @Size(max = 100) String search,
			@RequestParam(
					defaultValue = "writing,chat,speaking,shadowing,pronunciation") List<@Pattern(regexp = "writing|chat|speaking|shadowing|pronunciation") String> mode,
			@RequestParam(defaultValue = "newest") @Pattern(regexp = "newest|oldest") String sort) {
		return fresh(HttpStatus.OK,
				history.page(user.getId(), notebookId, mode, search, page, pageSize, "oldest".equals(sort)));
	}

	@GetMapping("/{sessionId}")
	ResponseEntity<PracticeResponses.Session> open(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable long sessionId) {
		return fresh(HttpStatus.OK, sessions.view(sessions.open(user.getId(), notebookId, sessionId)));
	}

	@DeleteMapping("/{sessionId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable long sessionId) {
		sessions.delete(user.getId(), notebookId, sessionId);
	}

	@PostMapping("/{sessionId}/actions")
	ResponseEntity<PracticeResponses.Session> act(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable long sessionId,
			@Valid @RequestBody PracticeRequests.Action request) {
		return fresh(HttpStatus.OK, practice.act(user.getId(), notebookId, sessionId, request));
	}

	@PostMapping("/{sessionId}/heartbeat")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void heartbeat(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable long sessionId) {
		sessions.keepAlive(user.getId(), notebookId, sessionId);
	}

	@PostMapping("/{sessionId}/discard")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void discard(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable long sessionId) {
		sessions.discard(user.getId(), notebookId, sessionId);
	}

	/** Lets the browser talk to the provider; every connection needs a new token. */
	@PostMapping("/{sessionId}/live-token")
	ResponseEntity<PracticeResponses.LiveToken> live(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable long sessionId) {
		return fresh(HttpStatus.OK, practice.live(user.getId(), notebookId, sessionId));
	}

	/** Explains a selection in a chat message or in a text read aloud; it is then collected like one from a text. */
	@PostMapping("/{sessionId}/explain")
	ResponseEntity<ReadingResponses.CandidateView> explain(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable long sessionId,
			@Valid @RequestBody PracticeRequests.Selection request) {
		return fresh(HttpStatus.OK, practice.explain(user.getId(), notebookId, sessionId, request));
	}

	private static <T> ResponseEntity<T> fresh(HttpStatus status, T body) {
		return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(body);
	}

}
