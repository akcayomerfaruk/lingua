-- Requests to the AI provider per user and day; the key is shared, so each user has a limit.
create table ai_usage (
    user_id   bigint not null references users (id) on delete cascade,
    usage_day date   not null,
    calls     int    not null,
    primary key (user_id, usage_day)
);

-- A word or topic has at most one lesson. Its material is reused; a new attempt gets new exercises.
create table lessons (
    id              bigint generated always as identity primary key,
    notebook_id     bigint      not null references notebooks (id) on delete cascade,
    word_id         bigint unique references words (id) on delete cascade,
    topic_id        bigint unique references topics (id) on delete cascade,
    -- The notebook fields the material was written for. If they change, it is written again.
    source          jsonb       not null,
    teaching        jsonb       not null,
    examples        jsonb       not null,
    exercises       jsonb       not null,
    -- Sentences of earlier attempts, so that new exercises do not repeat them.
    used_sentences  jsonb       not null,
    attempt_id      uuid        not null,
    -- False while the exercises still belong to the previous attempt.
    exercises_ready boolean     not null,
    created_at      timestamptz not null,
    updated_at      timestamptz not null,
    version         bigint      not null,
    constraint lessons_one_entry check (num_nonnulls(word_id, topic_id) = 1)
);

create index lessons_notebook_idx on lessons (notebook_id);
