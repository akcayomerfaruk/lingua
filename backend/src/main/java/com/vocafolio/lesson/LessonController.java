package com.vocafolio.lesson;

import com.vocafolio.account.AccountPrincipal;
import com.vocafolio.entry.EntryKind;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notebooks/{notebookId}/lessons")
class LessonController {

	private final LessonService lessons;

	private final LessonPlay play;

	private final LessonHistory history;

	LessonController(LessonService lessons, LessonPlay play, LessonHistory history) {
		this.lessons = lessons;
		this.play = play;
		this.history = history;
	}

	@PostMapping
	LessonResponse open(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@Valid @RequestBody OpenLessonRequest request) {
		return lessons.open(user.getId(), notebookId, request);
	}

	/** Finished lessons only. */
	@GetMapping("/history")
	LessonHistoryResponse.Page history(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@RequestParam EntryKind kind, @RequestParam(defaultValue = "1") @Min(1) @Max(1_000_000) int page,
			@RequestParam(name = "page_size", defaultValue = "5") @Min(1) @Max(50) int pageSize,
			@RequestParam(defaultValue = "") @Size(max = 100) String search,
			@RequestParam(defaultValue = "newest") @Pattern(regexp = "newest|oldest") String sort) {
		return history.page(user.getId(), notebookId, kind, search, page, pageSize, "oldest".equals(sort));
	}

	@GetMapping("/history/{recordId}")
	LessonHistoryResponse.Detail finished(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable Long recordId) {
		return history.detail(user.getId(), notebookId, recordId);
	}

	@GetMapping("/{id}")
	LessonResponse get(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id) {
		return lessons.get(user.getId(), notebookId, id);
	}

	@PostMapping("/{id}/exercises")
	LessonResponse prepareExercises(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id, @Valid @RequestBody PrepareExercisesRequest request) {
		return lessons.prepareExercises(user.getId(), notebookId, id, request);
	}

	@PostMapping("/{id}/actions")
	LessonResponse act(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id, @Valid @RequestBody LessonActionRequest request) {
		return play.act(user.getId(), notebookId, id, request);
	}

}
