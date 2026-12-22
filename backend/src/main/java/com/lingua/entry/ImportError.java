package com.lingua.entry;

import com.lingua.common.error.ApiException;

/** Why one row was left out. Rows are counted from 1. */
record ImportError(int row, String code, String message) {

	static ImportError of(int index, ApiException ex) {
		return new ImportError(index + 1, ex.getCode(), ex.getMessage());
	}

}
