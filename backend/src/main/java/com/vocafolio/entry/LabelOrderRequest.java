package com.vocafolio.entry;

import java.util.List;

import jakarta.validation.constraints.NotNull;

/** Every label of one scope, in the new order. */
record LabelOrderRequest(@NotNull List<@NotNull Long> labelIds) {
}
