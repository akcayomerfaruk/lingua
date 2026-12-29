package com.vocafolio.notebook;

import java.util.List;

import jakarta.validation.constraints.NotNull;

/** Every notebook of the user, in the new order. */
record ReorderRequest(@NotNull List<@NotNull Long> notebookIds) {
}
