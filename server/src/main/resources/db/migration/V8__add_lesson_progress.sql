-- Where the user is in the lesson. Lessons that already exist start at the teaching.
alter table lessons add column attempt jsonb not null default
    '{"stage": "learn", "arranged": 0, "written": 0, "mistakes": 0, "hints": 0, "reveals": 0,
      "recallCorrect": 0, "recallAttempts": 0, "repeated": false, "question": null}';

alter table lessons alter column attempt drop default;

-- Everything the user did in a lesson. The request id makes a repeated request harmless.
create table lesson_actions (
    id          bigint generated always as identity primary key,
    lesson_id   bigint        not null references lessons (id) on delete cascade,
    request_id  uuid          not null,
    attempt_id  uuid          not null,
    action      varchar(10)   not null
        check (action in ('NEXT', 'ANSWER', 'HINT', 'REVEAL', 'RESTART')),
    -- The next three are set for answers only.
    exercise    jsonb,
    answer      varchar(1000),
    judgement   jsonb,
    occurred_at timestamptz   not null,
    unique (lesson_id, request_id)
);
