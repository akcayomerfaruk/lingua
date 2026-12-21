package com.lingua.reading;

import java.util.UUID;

import com.lingua.account.AccountPrincipal;

import jakarta.validation.Valid;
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

/**
 * Reading, and collecting words and topics from a text or a lesson sentence. The paths are the
 * Python version's under the notebook. Answers are not cached: they hold receipts and AI drafts.
 */
@RestController
@RequestMapping("/api/notebooks/{notebookId}/reading")
class ReadingController {

	private final ReadingWriter writer;

	private final ReadingHistory history;

	private final SelectionExplainer explainer;

	private final EntryCollector collector;

	ReadingController(ReadingWriter writer, ReadingHistory history, SelectionExplainer explainer,
			EntryCollector collector) {
		this.writer = writer;
		this.history = history;
		this.explainer = explainer;
		this.collector = collector;
	}

	@PostMapping("/passage")
	ResponseEntity<ReadingResponses.Passage> passage(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @Valid @RequestBody ReadingRequests.Passage request) {
		return fresh(writer.passage(user.getId(), notebookId, request));
	}

	@PostMapping("/questions")
	ResponseEntity<ReadingResponses.Questions> questions(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @Valid @RequestBody ReadingRequests.Text request) {
		return fresh(writer.questions(user.getId(), notebookId, request.passage()));
	}

	@PostMapping("/history")
	ResponseEntity<ReadingResponses.Reading> archive(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @Valid @RequestBody ReadingRequests.Archive request) {
		return fresh(history.archive(user.getId(), notebookId, request));
	}

	@GetMapping("/history")
	ResponseEntity<ReadingResponses.History> history(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @RequestParam(defaultValue = "") @Size(max = 200) String q,
			@RequestParam(defaultValue = "1") int page,
			@RequestParam(defaultValue = "newest") @Pattern(regexp = "newest|oldest") String sort) {
		return fresh(history.page(user.getId(), notebookId, q, page, "oldest".equals(sort)));
	}

	@GetMapping("/history/{runId}")
	ResponseEntity<ReadingResponses.Reading> open(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable UUID runId) {
		return fresh(history.open(user.getId(), notebookId, runId));
	}

	@PostMapping("/history/{runId}/answer")
	ResponseEntity<ReadingResponses.Checked> answer(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable UUID runId, @Valid @RequestBody ReadingRequests.Answer request) {
		return fresh(history.answer(user.getId(), notebookId, runId, request.index(), request.option()));
	}

	@DeleteMapping("/history/{runId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable UUID runId) {
		history.delete(user.getId(), notebookId, runId);
	}

	@PostMapping("/explain")
	ResponseEntity<ReadingResponses.CandidateView> explain(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @Valid @RequestBody ReadingRequests.Selection request) {
		return fresh(explainer.explain(user.getId(), notebookId, request));
	}

	@PostMapping("/prepare")
	ResponseEntity<ReadingResponses.CandidateView> prepare(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @Valid @RequestBody ReadingRequests.Prepare request) {
		return fresh(collector.prepare(user.getId(), notebookId, request.token()));
	}

	@PostMapping("/revise")
	ResponseEntity<ReadingResponses.CandidateView> revise(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @Valid @RequestBody ReadingRequests.Revision request) {
		return fresh(collector.revise(user.getId(), notebookId, request));
	}

	@PostMapping("/save")
	ReadingResponses.SaveResult save(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@Valid @RequestBody ReadingRequests.Save request) {
		return collector.save(user.getId(), notebookId, request.tokens());
	}

	private static <T> ResponseEntity<T> fresh(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

}
