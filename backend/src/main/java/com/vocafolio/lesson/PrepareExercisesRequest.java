package com.vocafolio.lesson;

import java.util.UUID;

import jakarta.validation.constraints.NotNull;

/** {@code attemptId} is the attempt on the user's screen. */
record PrepareExercisesRequest(@NotNull UUID attemptId, String model) {
}
