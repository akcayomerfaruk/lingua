package com.vocafolio.account;

import com.vocafolio.common.error.ApiException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Logout is handled by Spring Security's filter; see {@link SecurityConfiguration}. */
@RestController
@RequestMapping("/api/auth")
class AuthController {

	private final RegistrationService registration;

	private final SessionLogin sessionLogin;

	private final UserAccountRepository accounts;

	AuthController(RegistrationService registration, SessionLogin sessionLogin, UserAccountRepository accounts) {
		this.registration = registration;
		this.sessionLogin = sessionLogin;
		this.accounts = accounts;
	}

	@PostMapping("/register")
	@ResponseStatus(HttpStatus.CREATED)
	AccountResponse register(@Valid @RequestBody RegisterRequest body, HttpServletRequest request,
			HttpServletResponse response) {
		UserAccount account = registration.register(body);
		sessionLogin.login(body.email(), body.password(), request, response);
		return AccountResponse.of(account);
	}

	@PostMapping("/login")
	AccountResponse login(@Valid @RequestBody LoginRequest body, HttpServletRequest request,
			HttpServletResponse response) {
		return currentAccount(sessionLogin.login(body.email(), body.password(), request, response));
	}

	@GetMapping("/me")
	AccountResponse me(@AuthenticationPrincipal AccountPrincipal principal) {
		return currentAccount(principal);
	}

	/** The CSRF filter writes the XSRF-TOKEN cookie on the way through; there is nothing left to do. */
	@GetMapping("/csrf")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void csrf() {
	}

	private AccountResponse currentAccount(AccountPrincipal principal) {
		return accounts.findById(principal.getId())
			.map(AccountResponse::of)
			.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "unauthenticated", "Sign in to continue"));
	}

}
