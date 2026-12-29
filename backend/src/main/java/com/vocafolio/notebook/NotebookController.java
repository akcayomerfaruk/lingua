package com.vocafolio.notebook;

import java.util.List;

import com.vocafolio.account.AccountPrincipal;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notebooks")
class NotebookController {

	private final NotebookService notebooks;

	NotebookController(NotebookService notebooks) {
		this.notebooks = notebooks;
	}

	@GetMapping
	List<NotebookResponse> list(@AuthenticationPrincipal AccountPrincipal user) {
		return notebooks.list(user.getId());
	}

	@GetMapping("/{id}")
	NotebookResponse get(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long id) {
		return notebooks.get(user.getId(), id);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	NotebookResponse create(@AuthenticationPrincipal AccountPrincipal user,
			@Valid @RequestBody CreateNotebookRequest body) {
		return notebooks.create(user.getId(), body);
	}

	@PutMapping("/order")
	List<NotebookResponse> reorder(@AuthenticationPrincipal AccountPrincipal user,
			@Valid @RequestBody ReorderRequest body) {
		return notebooks.reorder(user.getId(), body.notebookIds());
	}

	@GetMapping("/deletions")
	List<PendingDeletionResponse> pendingDeletions(@AuthenticationPrincipal AccountPrincipal user) {
		return notebooks.pendingDeletions(user.getId());
	}

	@PostMapping("/{id}/deletion")
	PendingDeletionResponse scheduleDeletion(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long id) {
		return notebooks.scheduleDeletion(user.getId(), id);
	}

	@DeleteMapping("/{id}/deletion")
	NotebookResponse undoDeletion(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long id) {
		return notebooks.undoDeletion(user.getId(), id);
	}

}
