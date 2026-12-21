-- Writing and chat. A session is temporary until the learner finishes it and chooses to keep it.
create table practice_sessions (
    id                bigint generated always as identity primary key,
    notebook_id       bigint       not null references notebooks (id) on delete cascade,
    mode              varchar(20)  not null check (mode in ('WRITING', 'CHAT')),
    status            varchar(10)  not null default 'ACTIVE' check (status in ('ACTIVE', 'COMPLETED')),
    -- Kept sessions are the history. Others are deleted soon after they are left or finished.
    kept              boolean      not null default false,
    -- Raised by every change, so an answer that arrives late cannot overwrite a newer one.
    revision          int          not null default 0,
    -- Task, draft, messages and feedback; emptied when a session is finished without keeping it.
    state             jsonb        not null,
    -- The latest requests already carried out; one sent again changes nothing.
    request_ids       text[]       not null default '{}',
    title             varchar(80)  not null default '',
    excerpt           varchar(220) not null default '',
    -- What finishing answered, for a finish request repeated after a lost answer.
    finished_revision int,
    finished_at       timestamptz,
    created_at        timestamptz  not null,
    updated_at        timestamptz  not null,
    last_seen_at      timestamptz  not null,
    check (not kept or status = 'COMPLETED'),
    check ((status = 'COMPLETED') = (finished_at is not null))
);

create index practice_sessions_history_idx on practice_sessions (notebook_id, mode, created_at, id) where kept;
create index practice_sessions_temporary_idx on practice_sessions (last_seen_at) where not kept;

alter table practice_records drop constraint practice_records_mode_check;
alter table practice_records add constraint practice_records_mode_check
    check (mode in ('READING', 'WRITING', 'CHAT'));
