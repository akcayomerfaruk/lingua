package com.vocafolio.entry;

import java.util.List;

record EntryPage<T>(List<T> items, int page, int pageSize, long total, int totalPages) {
}
