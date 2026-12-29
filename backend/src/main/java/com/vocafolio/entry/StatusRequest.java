package com.vocafolio.entry;

import jakarta.validation.constraints.NotNull;

record StatusRequest(@NotNull LearningStatus status) {
}
