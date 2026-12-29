package com.vocafolio.common.error;

import java.util.Locale;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.validation.ObjectError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

	private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

	@ExceptionHandler
	ResponseEntity<ApiError> handleApiException(ApiException ex) {
		var detail = new ApiError.Detail(ex.getCode(), ex.getMessage(), ex.getEntryId());
		return ResponseEntity.status(ex.getStatus()).body(new ApiError(detail));
	}

	/** Two edits of the same record met; the second one was based on an outdated version. */
	@ExceptionHandler
	ResponseEntity<ApiError> handleConcurrentEdit(OptimisticLockingFailureException ex) {
		return ResponseEntity.status(HttpStatus.CONFLICT)
			.body(ApiError.of("entry_changed", "This record was changed elsewhere; reload it first"));
	}

	/** The cause goes to the log only; clients must not see internal details. */
	@ExceptionHandler
	ResponseEntity<ApiError> handleUnexpected(Exception ex) {
		log.error("Unhandled exception", ex);
		return ResponseEntity.internalServerError()
			.body(ApiError.of("internal_error", "An unexpected error occurred"));
	}

	@Override
	protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
			HttpHeaders headers, HttpStatusCode status, WebRequest request) {
		String message = ex.getBindingResult()
			.getAllErrors()
			.stream()
			.map(ApiExceptionHandler::describe)
			.sorted()
			.collect(Collectors.joining("; "));
		return handleExceptionInternal(ex, ApiError.of("validation_error", message), headers,
				HttpStatus.UNPROCESSABLE_CONTENT, request);
	}

	private static String describe(ObjectError error) {
		if (error instanceof FieldError field) {
			// The default text of a failed conversion names Java classes.
			return field.getField() + ": " + (field.isBindingFailure() ? "invalid value" : field.getDefaultMessage());
		}
		return error.getObjectName() + ": " + error.getDefaultMessage();
	}

	/** Gives the errors Spring MVC raises itself (404, 405, malformed JSON...) the same body. */
	@Override
	protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
			HttpStatusCode statusCode, WebRequest request) {
		if (statusCode.is5xxServerError()) {
			log.error("Request failed", ex);
		}
		Object apiBody = body instanceof ApiError ? body : defaultBody(statusCode);
		return super.handleExceptionInternal(ex, apiBody, headers, statusCode, request);
	}

	private static ApiError defaultBody(HttpStatusCode statusCode) {
		HttpStatus status = HttpStatus.resolve(statusCode.value());
		if (status == null) {
			return ApiError.of("http_" + statusCode.value(), "Request failed");
		}
		// Locale.ROOT: a Turkish default locale would lower-case "I" to a dotless "ı".
		return ApiError.of(status.name().toLowerCase(Locale.ROOT), status.getReasonPhrase());
	}

}
