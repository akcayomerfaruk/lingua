package com.vocafolio.common.error;

import org.springframework.http.HttpStatus;

/** An expected failure that the client can recognise by its stable code. */
public class ApiException extends RuntimeException {

	private final HttpStatus status;

	private final String code;

	private final Long entryId;

	public ApiException(HttpStatus status, String code, String message) {
		this(status, code, message, null);
	}

	public ApiException(HttpStatus status, String code, String message, Long entryId) {
		super(message);
		this.status = status;
		this.code = code;
		this.entryId = entryId;
	}

	public HttpStatus getStatus() {
		return status;
	}

	public String getCode() {
		return code;
	}

	public Long getEntryId() {
		return entryId;
	}

}
