package com.vocafolio.stats;

import java.time.LocalDate;
import java.util.List;

import com.vocafolio.account.AccountPrincipal;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.format.annotation.DateTimeFormat.ISO;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notebooks/{notebookId}/stats")
class StatsController {

	private final StatsService stats;

	StatsController(StatsService stats) {
		this.stats = stats;
	}

	@GetMapping("/daily")
	List<DailyCount> daily(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId) {
		return stats.daily(user.getId(), notebookId);
	}

	@GetMapping("/days/{day}")
	DayDetail day(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId,
			@PathVariable @DateTimeFormat(iso = ISO.DATE) LocalDate day) {
		return stats.day(user.getId(), notebookId, day);
	}

}
