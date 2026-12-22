-- The voice that reads texts aloud is chosen apart from the text model. No value means the default.
alter table ai_preferences alter column text_model drop not null;
alter table ai_preferences add column speech_model varchar(100);

-- A listening is kept until the learner deletes it. It is shown once its audio and questions are
-- ready; a preparation that was given up is deleted after a day.
create table listenings (
    id            bigint generated always as identity primary key,
    notebook_id   bigint       not null references notebooks (id) on delete cascade,
    ready         boolean      not null default false,
    -- Raised by every change, so an answer that arrives late cannot overwrite a newer one.
    revision      int          not null default 0,
    -- Text, questions, checked answers and the place in the audio.
    state         jsonb        not null,
    title         varchar(200) not null default '',
    -- Set once every question is checked.
    correct_count int,
    finished_at   timestamptz,
    created_at    timestamptz  not null,
    updated_at    timestamptz  not null,
    check (finished_at is null or ready)
);

create index listenings_history_idx on listenings (notebook_id, created_at, id) where ready;
create index listenings_preparing_idx on listenings (updated_at) where not ready;

-- Audio is kept apart from the rows that lists and pages read.
create table listening_audio (
    listening_id bigint primary key references listenings (id) on delete cascade,
    audio        bytea            not null,
    seconds      double precision not null
);

-- The reference audio of shadowing and pronunciation: the whole text ("all") or one sentence.
create table practice_audio (
    session_id bigint      not null references practice_sessions (id) on delete cascade,
    segment    varchar(80) not null,
    audio      bytea       not null,
    primary key (session_id, segment)
);

-- What the learner recorded in a pronunciation practice, and the AI's review of it.
create table practice_takes (
    id           bigint generated always as identity primary key,
    session_id   bigint       not null references practice_sessions (id) on delete cascade,
    -- Chosen by the browser, so a recording sent again after a lost answer is stored once.
    client_id    varchar(100) not null,
    segment      varchar(80)  not null,
    -- The text the recording belongs to; null for recordings of the oldest Python version.
    reference_id varchar(80),
    media_type   varchar(60)  not null,
    audio        bytea        not null,
    audio_hash   char(64)     not null,
    seconds      double precision,
    silent       boolean      not null default false,
    analysis     jsonb,
    created_at   timestamptz  not null,
    unique (session_id, client_id)
);

-- Sound does not get smaller by compressing it again.
alter table listening_audio alter column audio set storage external;
alter table practice_audio alter column audio set storage external;
alter table practice_takes alter column audio set storage external;

alter table practice_sessions drop constraint practice_sessions_mode_check;
alter table practice_sessions add constraint practice_sessions_mode_check
    check (mode in ('WRITING', 'CHAT', 'SHADOWING', 'PRONUNCIATION'));
alter table practice_records drop constraint practice_records_mode_check;
alter table practice_records add constraint practice_records_mode_check
    check (mode in ('READING', 'LISTENING', 'WRITING', 'CHAT', 'SHADOWING', 'PRONUNCIATION'));
