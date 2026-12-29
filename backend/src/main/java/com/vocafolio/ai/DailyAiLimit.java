package com.vocafolio.ai;

import com.vocafolio.account.UserCalendar;
import com.vocafolio.common.error.ApiException;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
class DailyAiLimit {

	private final JdbcClient jdbc;

	private final UserCalendar calendar;

	private final int limit;

	DailyAiLimit(JdbcClient jdbc, UserCalendar calendar, AiProperties properties) {
		this.jdbc = jdbc;
		this.calendar = calendar;
		this.limit = properties.dailyCallLimit();
	}

	/** Counts before the call, because the provider charges for failed answers too. */
	void countCall(Long userId) {
		// Checking and counting are one statement, so simultaneous calls cannot pass the limit.
		int counted = jdbc.sql("""
				insert into ai_usage (user_id, usage_day, calls) values (:userId, :day, 1)
				on conflict (user_id, usage_day) do update set calls = ai_usage.calls + 1
				where ai_usage.calls < :limit""")
			.param("userId", userId)
			.param("day", calendar.today(userId))
			.param("limit", limit)
			.update();
		if (counted == 0) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "daily_ai_limit", "Today's AI limit is used up");
		}
	}

}
