-- The form in which text is searched: case is ignored and the Turkish letters İ, I and ı all
-- count as i. The collation is named so the result does not depend on the server's locale.
create function search_key(value text) returns text
    language sql immutable parallel safe
    return lower(translate(normalize(value), 'İIı', 'iii') collate "und-x-icu");

create table labels (
    id          bigint generated always as identity primary key,
    notebook_id bigint       not null references notebooks (id) on delete cascade,
    scope       varchar(10)  not null check (scope in ('WORD', 'TOPIC')),
    name        varchar(100) not null,
    color       varchar(7) check (color ~ '^#[0-9a-f]{6}$'),
    position    int          not null,
    created_at  timestamptz  not null
);

create unique index labels_name_key on labels (notebook_id, scope, lower(name collate "und-x-icu"));

create table words (
    id                        bigint generated always as identity primary key,
    -- Study history refers to this value and keeps it after the word is deleted.
    uid                       uuid         not null unique,
    notebook_id               bigint       not null references notebooks (id) on delete cascade,
    term                      varchar(200) not null,
    lexical_kind              varchar(10)  not null check (lexical_kind in ('WORD', 'PHRASE')),
    phonetic                  text,
    phonetic_native           text,
    pronunciation_note_native text,
    part_of_speech            varchar(20) check (part_of_speech in
        ('NOUN', 'VERB', 'ADJECTIVE', 'ADVERB', 'PRONOUN', 'PREPOSITION', 'CONJUNCTION', 'INTERJECTION',
         'ARTICLE', 'NUMERAL')),
    level                     varchar(2) check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
    definition_target         text,
    example_sentence          text,
    example_translation       text,
    synonyms                  text,
    antonyms                  text,
    word_family               text,
    learning_status           varchar(10)  not null
        check (learning_status in ('NEW', 'LEARNING', 'REVIEWING', 'LEARNED')),
    review_stage              int          not null check (review_stage between 0 and 5),
    next_review_date          date,
    learned_at                timestamptz,
    created_at                timestamptz  not null,
    updated_at                timestamptz  not null,
    version                   bigint       not null
);

create index words_notebook_created_idx on words (notebook_id, created_at, id);

create table word_meanings (
    word_id       bigint      not null references words (id) on delete cascade,
    language_code varchar(10) not null references languages (code),
    value         text        not null,
    primary key (word_id, language_code)
);

create table word_labels (
    word_id  bigint not null references words (id) on delete cascade,
    label_id bigint not null references labels (id) on delete cascade,
    primary key (word_id, label_id)
);

create index word_labels_label_idx on word_labels (label_id);
