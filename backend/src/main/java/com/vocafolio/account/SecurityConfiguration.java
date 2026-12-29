package com.vocafolio.account;

import java.util.List;

import com.vocafolio.common.error.ApiException;

import jakarta.servlet.DispatcherType;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.RequestCacheConfigurer;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.authentication.session.CompositeSessionAuthenticationStrategy;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.servlet.HandlerExceptionResolver;

@Configuration(proxyBeanMethods = false)
class SecurityConfiguration {

	private final HandlerExceptionResolver exceptionResolver;

	/** Filters run outside Spring MVC; this resolver gives their errors the shared error body. */
	SecurityConfiguration(@Qualifier("handlerExceptionResolver") HandlerExceptionResolver exceptionResolver) {
		this.exceptionResolver = exceptionResolver;
	}

	@Bean
	SecurityFilterChain securityFilterChain(HttpSecurity http, CsrfTokenRepository csrfTokens,
			SecurityContextRepository contextRepository) throws Exception {
		return http
			.authorizeHttpRequests(requests -> requests.dispatcherTypeMatchers(DispatcherType.ERROR)
				.permitAll()
				.requestMatchers("/actuator/health/**")
				.permitAll()
				.requestMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login")
				.permitAll()
				.requestMatchers(HttpMethod.GET, "/api/auth/csrf")
				.permitAll()
				// Closed by default: a new endpoint needs a login unless it is listed above.
				.anyRequest()
				.authenticated())
			// The browser app echoes the XSRF-TOKEN cookie in the X-XSRF-TOKEN header.
			.csrf(csrf -> csrf.spa().csrfTokenRepository(csrfTokens))
			.securityContext(context -> context.securityContextRepository(contextRepository))
			// Otherwise every rejected anonymous request would create a session row.
			.requestCache(RequestCacheConfigurer::disable)
			.logout(logout -> logout.logoutUrl("/api/auth/logout")
				.logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
			.exceptionHandling(
					errors -> errors.authenticationEntryPoint(unauthenticated()).accessDeniedHandler(forbidden()))
			.build();
	}

	@Bean
	CsrfTokenRepository csrfTokenRepository() {
		return CookieCsrfTokenRepository.withHttpOnlyFalse();
	}

	@Bean
	SecurityContextRepository securityContextRepository() {
		return new HttpSessionSecurityContextRepository();
	}

	/** A login gets a new session id and a new CSRF token, so values known before it are useless. */
	@Bean
	SessionAuthenticationStrategy sessionAuthenticationStrategy(CsrfTokenRepository csrfTokens) {
		return new CompositeSessionAuthenticationStrategy(
				List.of(new ChangeSessionIdAuthenticationStrategy(), new CsrfAuthenticationStrategy(csrfTokens)));
	}

	@Bean
	AuthenticationManager authenticationManager(UserDetailsService userDetails, PasswordEncoder passwordEncoder) {
		var provider = new DaoAuthenticationProvider(userDetails);
		provider.setPasswordEncoder(passwordEncoder);
		return new ProviderManager(provider);
	}

	/** BCrypt today; the stored {bcrypt} prefix allows changing the algorithm later. */
	@Bean
	PasswordEncoder passwordEncoder() {
		return PasswordEncoderFactories.createDelegatingPasswordEncoder();
	}

	private AuthenticationEntryPoint unauthenticated() {
		return (request, response, ex) -> exceptionResolver.resolveException(request, response, null,
				new ApiException(HttpStatus.UNAUTHORIZED, "unauthenticated", "Sign in to continue"));
	}

	private AccessDeniedHandler forbidden() {
		return (request, response, ex) -> {
			String code = ex instanceof CsrfException ? "csrf_invalid" : "forbidden";
			exceptionResolver.resolveException(request, response, null,
					new ApiException(HttpStatus.FORBIDDEN, code, "Request was refused"));
		};
	}

}
