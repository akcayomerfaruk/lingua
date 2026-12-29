package com.vocafolio.entry;

import java.util.stream.Collectors;

import jakarta.validation.Validator;

import org.springframework.stereotype.Component;

/** Applies the form's field rules to one import row, so a bad row does not refuse the whole file. */
@Component
class RowValidator {

	private final Validator validator;

	RowValidator(Validator validator) {
		this.validator = validator;
	}

	void check(Object row) {
		var violations = validator.validate(row);
		if (!violations.isEmpty()) {
			throw EntryErrors.validation(violations.stream()
				.map(violation -> violation.getPropertyPath() + ": " + violation.getMessage())
				.sorted()
				.collect(Collectors.joining("; ")));
		}
	}

}
