-- The selectable languages. Adding one is a new migration with a single insert.
create table languages (
    code        varchar(10)  primary key,
    name        varchar(100) not null,
    native_name varchar(100) not null,
    position    int          not null
);

insert into languages (code, name, native_name, position) values
    ('tr', 'Turkish', 'Türkçe', 0),
    ('en', 'English', 'English', 1),
    ('it', 'Italian', 'Italiano', 2),
    ('es', 'Spanish', 'Español', 3),
    ('de', 'German', 'Deutsch', 4),
    ('fr', 'French', 'Français', 5);

create table notebooks (
    id              bigint generated always as identity primary key,
    user_id         bigint      not null references users (id) on delete cascade,
    target_language varchar(10) not null references languages (code),
    native_language varchar(10) not null references languages (code),
    -- Helper codes in alphabetical order, so the same set always gives the same key.
    helper_key      varchar(40) not null,
    color           varchar(10) not null check (color in ('SAGE', 'SAND', 'BLUE', 'CLAY')),
    position        int         not null,
    created_at      timestamptz not null,
    -- Set while a deletion can still be undone; the row is removed after this moment.
    delete_after    timestamptz,
    constraint notebooks_languages_differ check (target_language <> native_language),
    constraint notebooks_languages_key unique (user_id, target_language, native_language, helper_key)
);

create index notebooks_delete_after_idx on notebooks (delete_after) where delete_after is not null;

create table notebook_helper_languages (
    notebook_id   bigint      not null references notebooks (id) on delete cascade,
    position      int         not null check (position between 0 and 2),
    language_code varchar(10) not null references languages (code),
    primary key (notebook_id, position),
    unique (notebook_id, language_code)
);
