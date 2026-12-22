-- One row per finished lesson. Rows are only ever added; statistics are counted from them.
create table study_records (
    id              bigint generated always as identity primary key,
    -- Names the finished lesson, so finishing it twice is counted once.
    event_key       varchar(160) not null unique,
    notebook_id     bigint       not null references notebooks (id) on delete cascade,
    entry_kind      varchar(10)  not null check (entry_kind in ('WORD', 'TOPIC')),
    -- Deliberately not a foreign key: deleting a word must not erase that it was studied.
    entry_uid       uuid         not null,
    mode            varchar(10)  not null check (mode in ('LEARN', 'REVIEW')),
    hints           int          not null,
    mistakes        int          not null,
    recall_correct  int          not null,
    recall_attempts int          not null,
    -- The user's own calendar day at that moment; it stays if their time zone changes later.
    study_day       date         not null,
    occurred_at     timestamptz  not null
);

create index study_records_notebook_day_idx on study_records (notebook_id, study_day);
