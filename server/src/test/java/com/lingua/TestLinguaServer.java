package com.lingua;

import org.springframework.boot.SpringApplication;

/** The server with a disposable database, for the browser tests of the frontend. */
public class TestLinguaServer {

	public static void main(String[] args) {
		SpringApplication.from(LinguaServerApplication::main).with(TestcontainersConfiguration.class).run(args);
	}

}
