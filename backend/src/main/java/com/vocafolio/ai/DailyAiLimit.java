package com.vocafolio.ai;

import com.vocafolio.account.UserCalendar;
import com.vocafolio.common.error.ApiException;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Component
class DailyAiLimit {

	private static final String CALLS_LEFT = "X-AI-Calls-Left";

	private final JdbcClient jdbc;

	private final UserCalendar calendar;

	private final int limit;

	DailyAiLimit(JdbcClient jdbc, UserCalendar calendar, AiProperties properties) {
		this.jdbc = jdbc;
		this.calendar = calendar;
		this.limit = properties.dailyCallLimit();
	}

	int limit() {
		return limit;
	}

	/** How many calls the user can still make today. */
	int left(Long userId) {
		int calls = jdbc.sql("select calls from ai_usage where user_id = :userId and usage_day = :day")
			.param("userId", userId)
			.param("day", calendar.today(userId))
			.query(Integer.class)
			.optional()
			.orElse(0);
		return Math.max(0, limit - calls);
	}

	/** Every answer that took a call says what is left, so no screen has to ask for it. */
	private static void tellBrowser(int left) {
		if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes request
				&& request.getResponse() != null) {
			request.getResponse().setHeader(CALLS_LEFT, String.valueOf(left));
		}
	}

	/** Counts before the call, because the provider charges for failed answers too. */
	void countCall(Long userId) {
		// Checking and counting are one statement, so simultaneous calls cannot pass the limit.
		Integer counted = jdbc.sql("""
				insert into ai_usage (user_id, usage_day, calls) values (:userId, :day, 1)
				on conflict (user_id, usage_day) do update set calls = ai_usage.calls + 1
				where ai_usage.calls < :limit
				returning calls""")
			.param("userId", userId)
			.param("day", calendar.today(userId))
			.param("limit", limit)
			.query(Integer.class)
			.optional()
			.orElse(null);
		tellBrowser(counted == null ? 0 : limit - counted);
		if (counted == null) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, AiAssistant.DAILY_LIMIT, "Today's AI limit is used up");
		}
	}

}
