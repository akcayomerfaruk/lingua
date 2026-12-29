package com.vocafolio.common.web;

import java.util.stream.Stream;

import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.core.convert.converter.ConverterFactory;
import org.springframework.format.FormatterRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Lets query parameters use the same lower-case enum names as the JSON bodies. */
@Configuration(proxyBeanMethods = false)
class EnumParameterConfiguration implements WebMvcConfigurer {

	@Override
	public void addFormatters(FormatterRegistry registry) {
		registry.addConverterFactory(new CaseInsensitiveEnumFactory());
	}

	private static final class CaseInsensitiveEnumFactory implements ConverterFactory<String, Enum<?>> {

		@Override
		public <T extends Enum<?>> Converter<String, T> getConverter(Class<T> type) {
			return source -> Stream.of(type.getEnumConstants())
				.filter(constant -> constant.name().equalsIgnoreCase(source))
				.findFirst()
				.orElseThrow(() -> new IllegalArgumentException("Unknown value"));
		}

	}

}
