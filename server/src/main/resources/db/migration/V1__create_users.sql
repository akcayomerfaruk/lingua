create table users (
    id            bigint generated always as identity primary key,
    email         varchar(254) not null,
    password_hash varchar(255) not null,
    time_zone     varchar(64)  not null,
    created_at    timestamptz  not null,
    constraint users_email_key unique (email)
);
