package com.vocafolio.account;

import com.vocafolio.common.error.ApiException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.stereotype.Component;

/** Checks the credentials and opens a server-side session for them. */
@Component
class SessionLogin {

	private final AuthenticationManager authenticationManager;

	private final SessionAuthenticationStrategy sessionStrategy;

	private final SecurityContextRepository contextRepository;

	SessionLogin(AuthenticationManager authenticationManager, SessionAuthenticationStrategy sessionStrategy,
			SecurityContextRepository contextRepository) {
		this.authenticationManager = authenticationManager;
		this.sessionStrategy = sessionStrategy;
		this.contextRepository = contextRepository;
	}

	AccountPrincipal login(String email, String password, HttpServletRequest request, HttpServletResponse response) {
		Authentication authentication = authenticate(email, password);
		sessionStrategy.onAuthentication(authentication, request, response);
		// The strategy dropped the old CSRF token; reading the new one writes its cookie.
		if (request.getAttribute(CsrfToken.class.getName()) instanceof CsrfToken token) {
			token.getToken();
		}
		var context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(authentication);
		SecurityContextHolder.setContext(context);
		contextRepository.saveContext(context, request, response);
		return (AccountPrincipal) authentication.getPrincipal();
	}

	private Authentication authenticate(String email, String password) {
		try {
			return authenticationManager
				.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(email, password));
		}
		catch (BadCredentialsException ex) {
			// Same answer for an unknown email and a wrong password.
			throw new ApiException(HttpStatus.UNAUTHORIZED, "invalid_credentials", "Email or password is incorrect");
		}
	}

}
