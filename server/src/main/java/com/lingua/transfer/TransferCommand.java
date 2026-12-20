package com.lingua.transfer;

import java.nio.file.Path;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;

/**
 * Copies the data of the Python version into an existing account, then exits. Started by hand with
 * {@code --source}, {@code --email} and, to overwrite the account's notebooks, {@code --replace=true}.
 * It is a program of its own: the server does not know it and no endpoint starts it.
 */
@EnableAutoConfiguration
@Import(PythonTransfer.class)
public class TransferCommand {

	private static final Logger log = LoggerFactory.getLogger(TransferCommand.class);

	public static void main(String[] args) {
		try (var context = new SpringApplicationBuilder(TransferCommand.class).web(WebApplicationType.NONE).run(args)) {
			Environment options = context.getEnvironment();
			TransferReport report = context.getBean(PythonTransfer.class)
				.run(Path.of(options.getRequiredProperty("source")), options.getRequiredProperty("email"),
						options.getProperty("replace", Boolean.class, false));
			log.info("Transfer finished.\n{}", report);
		}
	}

}
