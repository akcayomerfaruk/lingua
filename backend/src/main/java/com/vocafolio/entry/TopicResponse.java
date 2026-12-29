package com.vocafolio.entry;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

record TopicResponse(Long id, UUID uid, Long version, String title, String description, Level level,
		List<LabelResponse> labels, LearningStatus learningStatus, int reviewStage, LocalDate nextReviewDate,
		Instant learnedAt, Instant createdAt, Instant updatedAt) {

	static TopicResponse of(Topic topic) {
		return new TopicResponse(topic.getId(), topic.getUid(), topic.getVersion(), topic.getTitle(),
				topic.getDescription(), topic.getLevel(), LabelResponse.ordered(topic.getLabels()),
				topic.getLearningStatus(), topic.getReviewStage(), topic.getNextReviewDate(), topic.getLearnedAt(),
				topic.getCreatedAt(), topic.getUpdatedAt());
	}

}
