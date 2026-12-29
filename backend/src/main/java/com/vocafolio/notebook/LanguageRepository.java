package com.vocafolio.notebook;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

interface LanguageRepository extends JpaRepository<Language, String> {

	List<Language> findAllByOrderByPosition();

}
