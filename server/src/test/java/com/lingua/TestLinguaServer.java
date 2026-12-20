package com.lingua;

import org.springframework.boot.SpringApplication;

import com.lingua.lesson.BrowserLessons;

/** The server with a disposable database and prepared AI answers, for the browser tests of the frontend. */
public class TestLinguaServer {

	public static void main(String[] args) {
		SpringApplication.from(LinguaServerApplication::main)
			.with(TestcontainersConfiguration.class, BrowserLessons.class)
			.run(args);
	}

}
