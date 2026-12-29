package com.vocafolio.entry;

import java.util.List;

/** {@code skipped} counts the rows whose title was already in the notebook or earlier in the file. */
record TopicImportResponse(int created, int skipped, List<ImportError> errors) {
}
