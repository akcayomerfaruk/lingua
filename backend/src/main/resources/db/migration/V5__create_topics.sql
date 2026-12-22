create table topics (
    id               bigint generated always as identity primary key,
    -- Study history refers to this value and keeps it after the topic is deleted.
    uid              uuid         not null unique,
    notebook_id      bigint       not null references notebooks (id) on delete cascade,
    title            varchar(200) not null,
    description      text         not null,
    level            varchar(2) check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
    learning_status  varchar(10)  not null
        check (learning_status in ('NEW', 'LEARNING', 'REVIEWING', 'LEARNED')),
    review_stage     int          not null check (review_stage between 0 and 5),
    next_review_date date,
    learned_at       timestamptz,
    created_at       timestamptz  not null,
    updated_at       timestamptz  not null,
    version          bigint       not null
);

create index topics_notebook_created_idx on topics (notebook_id, created_at, id);

create table topic_labels (
    topic_id bigint not null references topics (id) on delete cascade,
    label_id bigint not null references labels (id) on delete cascade,
    primary key (topic_id, label_id)
);

create index topic_labels_label_idx on topic_labels (label_id);
