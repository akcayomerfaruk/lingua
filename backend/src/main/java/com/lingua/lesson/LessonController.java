package com.lingua.lesson;

import com.lingua.account.AccountPrincipal;

import jakarta.validation.Valid;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notebooks/{notebookId}/lessons")
class LessonController {

	private final LessonService lessons;

	private final LessonPlay play;

	LessonController(LessonService lessons, LessonPlay play) {
		this.lessons = lessons;
		this.play = play;
	}

	@PostMapping
	LessonResponse open(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@Valid @RequestBody OpenLessonRequest request) {
		return lessons.open(user.getId(), notebookId, request);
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
