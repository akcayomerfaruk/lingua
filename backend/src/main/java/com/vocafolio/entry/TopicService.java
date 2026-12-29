package com.vocafolio.entry;

import java.time.Clock;
import java.util.List;

import com.vocafolio.account.UserCalendar;
import com.vocafolio.notebook.NotebookAccess;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
class TopicService {

	private final NotebookAccess notebooks;

	private final TopicRepository topics;

	private final TopicSearch search;

	private final UserCalendar calendar;

	private final LabelSelection labels;

	private final EditGuard guard;

	private final Clock clock;

	TopicService(NotebookAccess notebooks, TopicRepository topics, TopicSearch search, UserCalendar calendar,
			LabelSelection labels, EditGuard guard, Clock clock) {
		this.notebooks = notebooks;
		this.topics = topics;
		this.search = search;
		this.calendar = calendar;
		this.labels = labels;
		this.guard = guard;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	EntryPage<TopicResponse> page(Long userId, Long notebookId, TopicQuery query) {
		notebooks.require(userId, notebookId);
		return search.page(notebookId, query, calendar.today(userId));
	}

	@Transactional(readOnly = true)
	StatusCounts counts(Long userId, Long notebookId) {
		notebooks.require(userId, notebookId);
		return search.counts(notebookId);
	}

	@Transactional(readOnly = true)
	List<TopicResponse> export(Long userId, Long notebookId) {
		notebooks.require(userId, notebookId);
		return topics.findByNotebookIdOrderByCreatedAtAscIdAsc(notebookId).stream().map(TopicResponse::of).toList();
	}

	@Transactional(readOnly = true)
	TopicResponse get(Long userId, Long notebookId, Long id) {
		notebooks.require(userId, notebookId);
		return TopicResponse.of(find(notebookId, id));
	}

	TopicResponse create(Long userId, Long notebookId, TopicRequest request) {
		notebooks.require(userId, notebookId);
		var topic = new Topic(notebookId, request.title(), request.description(), request.level(),
				labels.resolve(notebookId, LabelScope.TOPIC, request.labelIds()), clock.instant());
		return TopicResponse.of(topics.saveAndFlush(topic));
	}

	TopicResponse update(Long userId, Long notebookId, Long id, TopicRequest request) {
		notebooks.require(userId, notebookId);
		Topic topic = find(notebookId, id);
		topic.requireVersion(request.version());
		if (request.description() != null) {
			EntryContent.Content before = EntryContent.of(topic);
			guard.beforeEdit(notebookId, EntryKind.TOPIC, id, before,
					before.edited(request.title(), request.description(), null, request.level()),
					request.studyProgress());
		}
		topic.change(request.title(), request.description(), request.level(),
				labels.resolve(notebookId, LabelScope.TOPIC, request.labelIds()), clock.instant());
		return TopicResponse.of(topics.saveAndFlush(topic));
	}

	void delete(Long userId, Long notebookId, Long id) {
		notebooks.require(userId, notebookId);
		topics.delete(find(notebookId, id));
	}

	TopicResponse setStatus(Long userId, Long notebookId, Long id, LearningStatus status) {
		notebooks.require(userId, notebookId);
		Topic topic = find(notebookId, id);
		topic.chooseStatus(status, clock.instant());
		return TopicResponse.of(topics.saveAndFlush(topic));
	}

	TopicResponse attachLabel(Long userId, Long notebookId, Long id, Long labelId) {
		requireTopicAndLabel(userId, notebookId, id, labelId);
		if (topics.attachLabel(id, labelId) > 0) {
			topics.touch(id, clock.instant());
		}
		return TopicResponse.of(find(notebookId, id));
	}

	TopicResponse detachLabel(Long userId, Long notebookId, Long id, Long labelId) {
		requireTopicAndLabel(userId, notebookId, id, labelId);
		if (topics.detachLabel(id, labelId) > 0) {
			topics.touch(id, clock.instant());
		}
		return TopicResponse.of(find(notebookId, id));
	}

	private void requireTopicAndLabel(Long userId, Long notebookId, Long id, Long labelId) {
		notebooks.require(userId, notebookId);
		find(notebookId, id);
		labels.require(notebookId, LabelScope.TOPIC, labelId);
	}

	private Topic find(Long notebookId, Long id) {
		return topics.findByIdAndNotebookId(id, notebookId).orElseThrow(EntryErrors::topicNotFound);
	}

}
