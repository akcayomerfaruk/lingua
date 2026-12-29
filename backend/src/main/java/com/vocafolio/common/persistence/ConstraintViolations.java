package com.vocafolio.common.persistence;

import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;

public final class ConstraintViolations {

	private ConstraintViolations() {
	}

	/** Tells an expected violation, such as a duplicate, apart from an unexpected one. */
	public static boolean isViolationOf(DataIntegrityViolationException ex, String constraintName) {
		return ex.getCause() instanceof ConstraintViolationException violation
				&& constraintName.equals(violation.getConstraintName());
	}

}
