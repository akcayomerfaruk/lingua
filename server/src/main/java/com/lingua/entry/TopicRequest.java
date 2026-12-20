package com.lingua.entry;

import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** The whole topic as the form shows it. {@code version} is required for an update only. */
record TopicRequest(@NotBlank @Size(max = 200) String title, @Size(max = 4000) String description, Level level,
		@NotNull List<@NotNull Long> labelIds, Long version) {
}
