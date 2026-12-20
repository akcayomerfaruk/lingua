package com.lingua.entry;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

record LabelRequest(@NotBlank @Size(max = 100) String name,
		@Pattern(regexp = "#[0-9a-fA-F]{6}", message = "must look like #22c55e") String color) {
}
