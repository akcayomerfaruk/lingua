package com.lingua.account;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.ZoneId;

import com.lingua.common.error.ApiException;

import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
class RegistrationService {

	/** BCrypt uses at most 72 bytes of a password. */
	private static final int MAX_PASSWORD_BYTES = 72;

	private final UserAccountRepository accounts;

	private final PasswordEncoder passwordEncoder;

	private final Clock clock;

	RegistrationService(UserAccountRepository accounts, PasswordEncoder passwordEncoder, Clock clock) {
		this.accounts = accounts;
		this.passwordEncoder = passwordEncoder;
		this.clock = clock;
	}

	/** Not transactional on purpose: the slow password hash must not hold a database connection. */
	UserAccount register(RegisterRequest request) {
		if (request.password().getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
			throw invalid("password: must be at most 72 bytes");
		}
		if (!ZoneId.getAvailableZoneIds().contains(request.timeZone())) {
			throw invalid("timeZone: unknown time zone");
		}
		if (accounts.existsByEmail(UserAccount.normalizeEmail(request.email()))) {
			throw emailTaken();
		}
		var account = new UserAccount(request.email(), passwordEncoder.encode(request.password()), request.timeZone(),
				clock.instant());
		try {
			return accounts.saveAndFlush(account);
		}
		catch (DataIntegrityViolationException ex) {
			// Two simultaneous requests can both pass the check above; the unique constraint decides.
			if (ex.getCause() instanceof ConstraintViolationException violation
					&& UserAccount.EMAIL_CONSTRAINT.equals(violation.getConstraintName())) {
				throw emailTaken();
			}
			throw ex;
		}
	}

	private static ApiException emailTaken() {
		return new ApiException(HttpStatus.CONFLICT, "email_taken", "This email is already registered");
	}

	private static ApiException invalid(String message) {
		return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "validation_error", message);
	}

}
