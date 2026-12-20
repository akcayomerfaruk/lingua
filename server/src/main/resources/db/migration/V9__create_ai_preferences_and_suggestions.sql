-- The text model a user chose. No row means the server's default model.
create table ai_preferences (
    user_id    bigint       primary key references users (id) on delete cascade,
    text_model varchar(100) not null,
    updated_at timestamptz  not null
);

-- AI answers to word suggestions, per user: nobody sees another user's entries. The key is a hash
-- of the question (term, languages, sense, model and prompt version).
create table suggestion_cache (
    user_id      bigint      not null references users (id) on delete cascade,
    cache_key    char(64)    not null,
    payload      jsonb       not null,
    created_at   timestamptz not null,
    last_used_at timestamptz,
    hits         int         not null default 0,
    primary key (user_id, cache_key)
);
