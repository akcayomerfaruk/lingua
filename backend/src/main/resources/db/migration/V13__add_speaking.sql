-- Live speaking. The browser talks to the provider itself; only the transcript is stored, never sound.
alter table practice_sessions drop constraint practice_sessions_mode_check;
alter table practice_sessions add constraint practice_sessions_mode_check
    check (mode in ('WRITING', 'CHAT', 'SPEAKING', 'SHADOWING', 'PRONUNCIATION'));
alter table practice_records drop constraint practice_records_mode_check;
alter table practice_records add constraint practice_records_mode_check
    check (mode in ('READING', 'LISTENING', 'WRITING', 'CHAT', 'SPEAKING', 'SHADOWING', 'PRONUNCIATION'));

-- The model that holds live conversations. No value means the default.
alter table ai_preferences add column live_model varchar(100);
