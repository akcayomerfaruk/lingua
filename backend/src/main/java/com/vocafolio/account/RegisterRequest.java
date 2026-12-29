package com.vocafolio.account;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

record RegisterRequest(@NotBlank @Email @Size(max = 254) String email, @NotNull @Size(min = 12) String password,
		@NotBlank String timeZone) {

	/** Records print every field by default; the password must not reach the logs. */
	@Override
	public String toString() {
		return "RegisterRequest[timeZone=" + timeZone + "]";
	}

}
