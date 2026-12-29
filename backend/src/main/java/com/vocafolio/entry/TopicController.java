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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notebooks/{notebookId}/topics")
class TopicController {

	private final TopicService topics;

	private final TopicImportService imports;

	TopicController(TopicService topics, TopicImportService imports) {
		this.topics = topics;
		this.imports = imports;
	}

	@GetMapping
	EntryPage<TopicResponse> page(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@Valid TopicQuery query) {
		return topics.page(user.getId(), notebookId, query);
	}

	@GetMapping("/counts")
	StatusCounts counts(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId) {
		return topics.counts(user.getId(), notebookId);
	}

	@GetMapping("/export")
	List<TopicResponse> export(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId) {
		return topics.export(user.getId(), notebookId);
	}

	@GetMapping("/{id}")
	TopicResponse get(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id) {
		return topics.get(user.getId(), notebookId, id);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	TopicResponse create(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@Valid @RequestBody TopicRequest body) {
		return topics.create(user.getId(), notebookId, body);
	}

	@PostMapping("/import")
	TopicImportResponse importRows(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@Valid @RequestBody TopicImportRequest body) {
		return imports.importRows(user.getId(), notebookId, body);
	}

	@PutMapping("/{id}")
	TopicResponse update(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id, @Valid @RequestBody TopicRequest body) {
		return topics.update(user.getId(), notebookId, id, body);
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId, @PathVariable Long id) {
		topics.delete(user.getId(), notebookId, id);
	}

	@PutMapping("/{id}/status")
	TopicResponse setStatus(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id, @Valid @RequestBody StatusRequest body) {
		return topics.setStatus(user.getId(), notebookId, id, body.status());
	}

	@PutMapping("/{id}/labels/{labelId}")
	TopicResponse attachLabel(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id, @PathVariable Long labelId) {
		return topics.attachLabel(user.getId(), notebookId, id, labelId);
	}

	@DeleteMapping("/{id}/labels/{labelId}")
	TopicResponse detachLabel(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id, @PathVariable Long labelId) {
		return topics.detachLabel(user.getId(), notebookId, id, labelId);
	}

}
