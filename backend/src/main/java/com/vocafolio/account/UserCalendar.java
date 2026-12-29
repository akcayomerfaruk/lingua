package com.vocafolio.account;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Answers "which day is it?" for a user. The server's own time zone never plays a part. */
@Component
public class UserCalendar {

	private final UserAccountRepository accounts;

	private final Clock clock;

	UserCalendar(UserAccountRepository accounts, Clock clock) {
		this.accounts = accounts;
		this.clock = clock;
	}

	/** One moment and the user's calendar day at that moment. */
	public record Moment(Instant instant, LocalDate day) {
	}

	@Transactional(readOnly = true)
	public Moment now(Long userId) {
		ZoneId zone = ZoneId.of(accounts.findById(userId).orElseThrow().getTimeZone());
		Instant instant = clock.instant();
		return new Moment(instant, LocalDate.ofInstant(instant, zone));
	}

	public LocalDate today(Long userId) {
		return now(userId).day();
	}

}
