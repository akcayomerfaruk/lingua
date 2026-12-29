package com.vocafolio.entry;

import java.util.List;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** {@code labelName} is put on every imported word and created if it does not exist yet. */
record WordImportRequest(@NotNull @Size(max = 2000) List<@NotNull Row> rows, @Size(max = 100) String labelName,
		@Pattern(regexp = LabelRequest.COLOR, message = LabelRequest.COLOR_MESSAGE) String labelColor) {

	/**
	 * A replaced word needs its id and, inside {@code word}, the version the user saw. Its present
	 * labels are kept; an import only adds labels.
	 */
	record Row(@NotNull ImportAction action, Long replaceWordId, @NotNull WordRequest word) {
	}

}
