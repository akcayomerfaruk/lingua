package com.vocafolio.entry;

import java.util.List;

record WordImportResponse(int created, int replaced, List<ImportError> errors, LabelResponse label) {
}
