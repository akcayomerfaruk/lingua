package com.vocafolio.listening;

import com.vocafolio.account.AccountPrincipal;
import com.vocafolio.common.web.AudioResponse;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.core.io.Resource;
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

/** Listening. The paths below the listening are those of the other practice areas. */
@RestController
@RequestMapping("/api/notebooks/{notebookId}/listening")
class ListeningController {

	private final ListeningService service;

	private final Listenings listenings;

	ListeningController(ListeningService service, Listenings listenings) {
		this.service = service;
		this.listenings = listenings;
	}

	@PostMapping
	ResponseEntity<ListeningResponses.Session> create(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @Valid @RequestBody ListeningRequests.Create request) {
		return fresh(HttpStatus.CREATED, Listenings.view(service.create(user.getId(), notebookId, request)));
	}

	@GetMapping("/history-page")
	ResponseEntity<ListeningResponses.HistoryPage> history(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @RequestParam(defaultValue = "1") @Min(1) @Max(1_000_000) int page,
			@RequestParam(name = "page_size", defaultValue = "8") @Min(1) @Max(50) int pageSize,
			@RequestParam(defaultValue = "") @Size(max = 100) String search,
			@RequestParam(defaultValue = "newest") @Pattern(regexp = "newest|oldest") String sort) {
		return fresh(HttpStatus.OK,
				listenings.history(user.getId(), notebookId, search, page, pageSize, "oldest".equals(sort)));
	}

	@GetMapping("/{id}")
	ResponseEntity<ListeningResponses.Session> open(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable long id) {
		return fresh(HttpStatus.OK, Listenings.view(listenings.open(user.getId(), notebookId, id)));
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId, @PathVariable long id) {
		listenings.delete(user.getId(), notebookId, id);
	}

	@PostMapping("/{id}/actions")
	ResponseEntity<ListeningResponses.Session> act(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable long id, @Valid @RequestBody ListeningRequests.Action request) {
		return fresh(HttpStatus.OK, Listenings.view(service.act(user.getId(), notebookId, id, request)));
	}

	/** Reads the text aloud; a listening that has its audio already gets no new one. */
	@PostMapping("/{id}/audio")
	ResponseEntity<Resource> createAudio(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable long id) {
		return AudioResponse.wav(service.createAudio(user.getId(), notebookId, id));
	}

	@GetMapping("/{id}/audio")
	ResponseEntity<Resource> audio(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable long id) {
		return AudioResponse.wav(service.audio(user.getId(), notebookId, id));
	}

	private static <T> ResponseEntity<T> fresh(HttpStatus status, T body) {
		return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(body);
	}

}
