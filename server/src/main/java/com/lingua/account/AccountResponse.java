package com.lingua.account;

record AccountResponse(Long id, String email, String timeZone) {

	static AccountResponse of(UserAccount account) {
		return new AccountResponse(account.getId(), account.getEmail(), account.getTimeZone());
	}

}
