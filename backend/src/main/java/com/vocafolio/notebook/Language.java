package com.vocafolio.notebook;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "languages")
class Language {

	@Id
	private String code;

	private String name;

	private String nativeName;

	private int position;

	protected Language() {
	}

	String getCode() {
		return code;
	}

	String getName() {
		return name;
	}

	String getNativeName() {
		return nativeName;
	}

}
