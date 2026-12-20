package com.lingua.entry;

import java.util.List;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import org.springframework.web.bind.annotation.BindParam;

/** Query parameters of the topic list. Choices within one filter mean "or", filters combine with "and". */
record TopicQuery(@Min(1) Integer page, @BindParam("page_size") @Min(1) @Max(100) Integer pageSize, EntrySort sort,
		@Size(max = 200) String search, @BindParam("status") List<LearningStatus> statuses,
		@BindParam("level") List<Level> levels, @BindParam("label_id") List<Long> labelIds) {

	TopicQuery {
		page = page == null ? 1 : page;
		pageSize = pageSize == null ? 25 : pageSize;
		sort = sort == null ? EntrySort.CREATED_ASC : sort;
		search = search == null ? "" : search.strip();
		statuses = statuses == null ? List.of() : statuses;
		levels = levels == null ? List.of() : levels;
		labelIds = labelIds == null ? List.of() : labelIds;
	}

}
