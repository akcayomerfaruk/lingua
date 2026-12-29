package com.vocafolio.entry;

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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notebooks/{notebookId}/labels")
class LabelController {

	private final LabelService labels;

	LabelController(LabelService labels) {
		this.labels = labels;
	}

	@GetMapping
	List<LabelResponse> list(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@RequestParam LabelScope scope) {
		return labels.list(user.getId(), notebookId, scope);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	LabelResponse create(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@RequestParam LabelScope scope, @Valid @RequestBody LabelRequest body) {
		return labels.create(user.getId(), notebookId, scope, body);
	}

	@PutMapping("/{id}")
	LabelResponse update(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id, @Valid @RequestBody LabelRequest body) {
		return labels.update(user.getId(), notebookId, id, body);
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId, @PathVariable Long id) {
		labels.delete(user.getId(), notebookId, id);
	}

	@PutMapping("/order")
	List<LabelResponse> reorder(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@RequestParam LabelScope scope, @Valid @RequestBody LabelOrderRequest body) {
		return labels.reorder(user.getId(), notebookId, scope, body.labelIds());
	}

}
