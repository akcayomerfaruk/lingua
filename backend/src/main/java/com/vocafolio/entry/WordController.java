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
@RequestMapping("/api/notebooks/{notebookId}/words")
class WordController {

	private final WordService words;

	private final WordImportService imports;

	WordController(WordService words, WordImportService imports) {
		this.words = words;
		this.imports = imports;
	}

	@GetMapping
	EntryPage<WordListItem> page(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@Valid WordQuery query) {
		return words.page(user.getId(), notebookId, query);
	}

	@GetMapping("/counts")
	StatusCounts counts(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId) {
		return words.counts(user.getId(), notebookId);
	}

	@GetMapping("/export")
	List<WordResponse> export(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId) {
		return words.export(user.getId(), notebookId);
	}

	@GetMapping("/{id}")
	WordResponse get(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id) {
		return words.get(user.getId(), notebookId, id);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	WordResponse create(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@Valid @RequestBody WordRequest body) {
		return words.create(user.getId(), notebookId, body);
	}

	@PostMapping("/import")
	WordImportResponse importRows(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@Valid @RequestBody WordImportRequest body) {
		return imports.importRows(user.getId(), notebookId, body);
	}

	@PutMapping("/{id}")
	WordResponse update(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id, @Valid @RequestBody WordRequest body) {
		return words.update(user.getId(), notebookId, id, body);
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId, @PathVariable Long id) {
		words.delete(user.getId(), notebookId, id);
	}

	@PutMapping("/{id}/status")
	WordResponse setStatus(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id, @Valid @RequestBody StatusRequest body) {
		return words.setStatus(user.getId(), notebookId, id, body.status());
	}

	@PutMapping("/{id}/labels/{labelId}")
	WordResponse attachLabel(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id, @PathVariable Long labelId) {
		return words.attachLabel(user.getId(), notebookId, id, labelId);
	}

	@DeleteMapping("/{id}/labels/{labelId}")
	WordResponse detachLabel(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable Long id, @PathVariable Long labelId) {
		return words.detachLabel(user.getId(), notebookId, id, labelId);
	}

}
