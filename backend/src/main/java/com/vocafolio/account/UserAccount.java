package com.vocafolio.account;

import java.time.Instant;
import java.util.Locale;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "users")
class UserAccount {

	static final String EMAIL_CONSTRAINT = "users_email_key";

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	private String email;

	private String passwordHash;

	private String timeZone;

	private Instant createdAt;

	protected UserAccount() {
	}

	UserAccount(String email, String passwordHash, String timeZone, Instant createdAt) {
		this.email = normalizeEmail(email);
		this.passwordHash = passwordHash;
		this.timeZone = timeZone;
		this.createdAt = createdAt;
	}

	/** Locale.ROOT keeps "I" from becoming a dotless "ı" when the server runs in Turkish. */
	static String normalizeEmail(String email) {
		return email.toLowerCase(Locale.ROOT);
	}

	Long getId() {
		return id;
	}

	String getEmail() {
		return email;
	}

	String getPasswordHash() {
		return passwordHash;
	}

	String getTimeZone() {
		return timeZone;
	}

}
