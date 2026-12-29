package com.vocafolio.account;

import java.util.List;

import org.springframework.security.core.userdetails.User;

/**
 * The signed-in user, as stored in the session. Controllers take the owner's id from here and
 * never from the request. Spring Security erases the password hash after login.
 */
public class AccountPrincipal extends User {

	private static final long serialVersionUID = 1L;

	private final Long id;

	AccountPrincipal(UserAccount account) {
		super(account.getEmail(), account.getPasswordHash(), List.of());
		this.id = account.getId();
	}

	public Long getId() {
		return id;
	}

}
