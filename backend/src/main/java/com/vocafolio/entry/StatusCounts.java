package com.vocafolio.entry;

import com.fasterxml.jackson.annotation.JsonProperty;

record StatusCounts(long total, @JsonProperty("new") long fresh, long learning, long reviewing, long learned) {
}
