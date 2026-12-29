package com.vocafolio.common.error;

import com.fasterxml.jackson.annotation.JsonInclude;

/** Error body shared by every endpoint: {@code {"detail": {"code", "message", "entry_id"?}}}. */
public record ApiError(Detail detail) {

	static ApiError of(String code, String message) {
		return new ApiError(new Detail(code, message, null));
	}

	@JsonInclude(JsonInclude.Include.NON_NULL)
	public record Detail(String code, String message, Long entryId) {
	}

}
