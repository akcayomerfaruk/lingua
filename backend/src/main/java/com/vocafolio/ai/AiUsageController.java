package com.vocafolio.ai;

import com.vocafolio.account.AccountPrincipal;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** How much of today's limit is left. */
@RestController
class AiUsageController {

	private final DailyAiLimit limit;

	AiUsageController(DailyAiLimit limit) {
		this.limit = limit;
	}

	record UsageResponse(int limit, int left) {
	}

	@GetMapping("/api/ai/usage")
	UsageResponse usage(@AuthenticationPrincipal AccountPrincipal user) {
		return new UsageResponse(limit.limit(), limit.left(user.getId()));
	}

}
