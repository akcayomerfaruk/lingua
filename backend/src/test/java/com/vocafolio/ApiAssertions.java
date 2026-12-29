package com.vocafolio;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;

import com.jayway.jsonpath.JsonPath;

public final class ApiAssertions {

	private ApiAssertions() {
	}

	public static void assertError(HttpResponse<String> response, int status, String code) {
		assertThat(response.statusCode()).as(response.body()).isEqualTo(status);
		assertThat(ApiAssertions.<String>read(response, "$.detail.code")).isEqualTo(code);
	}

	public static <T> T read(HttpResponse<String> response, String path) {
		return JsonPath.read(response.body(), path);
	}

}
