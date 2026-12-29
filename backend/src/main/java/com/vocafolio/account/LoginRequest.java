package com.vocafolio.account;

import jakarta.validation.constraints.NotNull;

record LoginRequest(@NotNull String email, @NotNull String password) {

	/** Records print every field by default; the password must not reach the logs. */
	@Override
	public String toString() {
		return "LoginRequest[]";
	}

}
