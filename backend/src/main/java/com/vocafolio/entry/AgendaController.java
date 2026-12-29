package com.vocafolio.entry;

import com.vocafolio.account.AccountPrincipal;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AgendaController {

	private final AgendaService agenda;

	AgendaController(AgendaService agenda) {
		this.agenda = agenda;
	}

	@GetMapping("/api/notebooks/{notebookId}/agenda")
	AgendaResponse agenda(@AuthenticationPrincipal AccountPrincipal user, @PathVariable Long notebookId) {
		return agenda.agenda(user.getId(), notebookId);
	}

}
