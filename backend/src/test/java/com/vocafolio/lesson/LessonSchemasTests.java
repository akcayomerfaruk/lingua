package com.vocafolio.lesson;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;

/** The provider refuses schemas whose limits multiply; the fake one in the other tests would not notice. */
class LessonSchemasTests {

	@Test
	void listsInsideExerciseListsHaveNoLimits() {
		for (LessonPart part : LessonPart.values()) {
			Map<String, Object> groups = child(LessonSchemas.draft(part.amount()), "properties");
			groups.keySet().stream().filter(name -> !name.equals("teaching")).forEach(group -> {
				Map<String, Object> fields = child(child(child(groups, group), "items"), "properties");
				assertThat(fields.values()).as(group).noneMatch(LessonSchemasTests::limited);
			});
		}
	}

	private static boolean limited(Object schema) {
		return ((Map<?, ?>) schema).containsKey("maxItems") || ((Map<?, ?>) schema).containsKey("minItems");
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> child(Map<String, Object> schema, String name) {
		return (Map<String, Object>) schema.get(name);
	}

}
