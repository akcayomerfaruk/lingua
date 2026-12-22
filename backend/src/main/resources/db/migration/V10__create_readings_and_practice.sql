-- A reading is kept once its questions are ready; the learner checks the answers later, one by one.
create table readings (
    id              bigint generated always as identity primary key,
    notebook_id     bigint       not null references notebooks (id) on delete cascade,
    -- Chosen by the browser, so a request repeated after a lost answer saves nothing twice.
    run_id          uuid         not null,
    title           varchar(200) not null,
    passage         text         not null,
    level           varchar(2) check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
    word_count      int          not null,
    -- Each question with its options, the right answer, the explanation and the quoted evidence.
    questions       jsonb        not null,
    -- The option chosen for each question, null where none was chosen.
    selections      jsonb        not null,
    -- The options that were checked; null until the first check.
    checked_answers jsonb,
    -- Set once every question is checked.
    correct_count   int,
    finished_at     timestamptz  not null,
    unique (notebook_id, run_id)
);

create index readings_notebook_finished_idx on readings (notebook_id, finished_at, run_id);

-- One row per finished practice, such as a reading whose questions were all checked.
-- Like study_records, rows are only ever added and survive the deletion of what was practised.
create table practice_records (
    id          bigint generated always as identity primary key,
    event_key   varchar(160) not null unique,
    notebook_id bigint       not null references notebooks (id) on delete cascade,
    mode        varchar(20)  not null check (mode in ('READING')),
    study_day   date         not null,
    occurred_at timestamptz  not null
);

create index practice_records_notebook_day_idx on practice_records (notebook_id, study_day);
