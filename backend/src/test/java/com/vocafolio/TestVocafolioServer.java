package com.vocafolio;

import org.springframework.boot.SpringApplication;

import com.vocafolio.lesson.BrowserLessons;

/** The server with a disposable database and prepared AI answers, for the browser tests of the frontend. */
public class TestVocafolioServer {

	public static void main(String[] args) {
		SpringApplication.from(VocafolioServerApplication::main)
			.with(TestcontainersConfiguration.class, BrowserLessons.class)
			.run(args);
	}

}
