package com.vocafolio.account;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface UserAccountRepository extends JpaRepository<UserAccount, Long> {

	boolean existsByEmail(String email);

	Optional<UserAccount> findByEmail(String email);

}
