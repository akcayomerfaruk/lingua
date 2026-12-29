package com.vocafolio.practice;

import java.io.IOException;
import java.util.List;

import com.vocafolio.account.AccountPrincipal;
import com.vocafolio.common.web.AudioResponse;
import com.vocafolio.practice.PracticeTakes.Recording;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The reference audio and the recordings of shadowing and pronunciation. */
@RestController
@RequestMapping("/api/notebooks/{notebookId}/practice/{sessionId}")
class SoundController {

	private static final int MAX_RECORDING = 5_000_000;

	private final SoundService sound;

	SoundController(SoundService sound) {
		this.sound = sound;
	}

	@PostMapping("/audio")
	ResponseEntity<Resource> createAudio(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable long sessionId, @RequestParam(defaultValue = SoundRules.WHOLE) @Size(max = 80) String segment) {
		return AudioResponse.wav(sound.createAudio(user.getId(), notebookId, sessionId, segment));
	}

	@GetMapping("/audio")
	ResponseEntity<Resource> audio(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable long sessionId, @RequestParam(defaultValue = SoundRules.WHOLE) @Size(max = 80) String segment) {
		return AudioResponse.wav(sound.audio(user.getId(), notebookId, sessionId, segment));
	}

	@GetMapping("/recordings")
	ResponseEntity<List<PracticeResponses.TakeView>> takes(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable long sessionId) {
		return fresh(sound.takes(user.getId(), notebookId, sessionId));
	}

	/** The body is the WAV file itself; {@code X-Take-Id} is the same when it is sent again. */
	@PostMapping("/recordings")
	ResponseEntity<List<PracticeResponses.TakeView>> record(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable long sessionId,
			@RequestParam(defaultValue = SoundRules.WHOLE) @Size(max = 80) String segment,
			@RequestParam(name = "reference_id", required = false) @Size(max = 80) String referenceId,
			@RequestHeader("X-Take-Id") @Pattern(regexp = "[A-Za-z0-9_-]{1,100}") String takeId,
			HttpServletRequest request) throws IOException {
		// Read here and not by Spring, so that a body of any size cannot fill the memory.
		byte[] file = request.getInputStream().readNBytes(MAX_RECORDING + 1);
		if (file.length > MAX_RECORDING) {
			throw PracticeErrors.recordingTooLarge();
		}
		return fresh(sound.record(user.getId(), notebookId, sessionId, takeId, segment, referenceId, file));
	}

	@PostMapping("/recordings/{takeId}/evaluate")
	ResponseEntity<List<PracticeResponses.TakeView>> evaluate(@AuthenticationPrincipal AccountPrincipal user,
			@PathVariable Long notebookId, @PathVariable long sessionId, @PathVariable long takeId) {
		return fresh(sound.evaluate(user.getId(), notebookId, sessionId, takeId));
	}

	@GetMapping("/recordings/{takeId}")
	ResponseEntity<Resource> recording(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable long sessionId, @PathVariable long takeId) {
		Recording recording = sound.recording(user.getId(), notebookId, sessionId, takeId);
		return AudioResponse.of(MediaType.parseMediaType(recording.mediaType()), recording.audio());
	}

	@DeleteMapping("/recordings/{takeId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void remove(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable long sessionId, @PathVariable long takeId) {
		sound.remove(user.getId(), notebookId, sessionId, takeId);
	}

	private static <T> ResponseEntity<T> fresh(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

}
