-- Writing, chat and speaking are in the history from the first thing the learner writes or says, not
-- only when they are finished. The sound practices are still kept only when the learner asks for it.
alter table practice_sessions drop constraint practice_sessions_check;
alter table practice_sessions add constraint practice_sessions_kept_check
    check (not kept or status = 'COMPLETED' or mode in ('WRITING', 'CHAT', 'SPEAKING'));
