-- A small database of the Python version: its tables with the columns the transfer reads.
create table languages (id integer primary key, code text);
create table courses (id integer primary key, target_language_id integer, native_language_id integer,
    order_index integer, color text, created_at text);
create table course_helpers (course_id integer, language_id integer, position integer);
create table course_deletions (token text, course_id integer, expires_at text, restored_at text);
create table labels (id integer primary key, course_id integer, scope text, name text, color text,
    order_index integer, created_at text);
create table words (id integer primary key, uid text, course_id integer, term text, phonetic text,
    phonetic_native text, pronunciation_note_native text, part_of_speech text, level text, definition_target text,
    example_sentence text, example_translation text, synonyms text, antonyms text, word_family text,
    lexical_kind text, learning_status text, review_stage integer, next_review_date text, learned_at text,
    created_at text, updated_at text);
create table word_meanings (id integer primary key, word_id integer, language_id integer, value text);
create table word_labels (word_id integer, label_id integer);
create table topics (id integer primary key, uid text, course_id integer, title text, description text, level text,
    status text, review_stage integer, next_review_date text, learned_at text, order_index integer, created_at text);
create table topic_labels (topic_id integer, label_id integer);
create table study_activities (id integer primary key, event_key text, course_id integer, kind text, mode text,
    entry_id integer, entry_uid text, hints integer, mistakes integer, recall_correct integer,
    recall_attempts integer, occurred_at text);
create table reading_history (course_id integer, run_id text, title text, search_title text, passage text,
    level text, word_count integer, question_count integer, correct_count integer, questions text, selections text,
    checked_answers text, finished_at text, primary key (course_id, run_id));
create table practice_sessions (id integer primary key, course_id integer, mode text, status text, revision integer,
    state text, audio blob, created_at text, updated_at text);
create table context_lessons (id integer primary key, course_id integer, word_id integer, topic_id integer,
    content text, created_at text, updated_at text);

insert into languages values (1, 'en'), (2, 'it'), (4, 'de'), (7, 'tr');
insert into courses values
    (5, 1, 7, 1, 'clay', '2026-07-01 08:00:00'),
    (9, 2, 7, 0, 'sage', '2026-06-30 18:32:30');
insert into course_helpers values (9, 4, 0), (9, 1, 1);
insert into labels values
    (3, 9, 'word', 'Hayvan', '#22C55E', 4, '2026-07-01 08:00:00'),
    (4, 9, 'topic', 'Zaman', null, 0, '2026-07-01 08:00:00');
insert into words values
    (25, '11111111-1111-4111-8111-111111111111', 9, 'gatto', 'ˈɡatto', 'GAT-to', null, 'noun', 'A1', null,
     'Il gatto dorme.', 'Kedi uyuyor.', null, null, null, 'word', 'reviewing', 2, '2026-07-10',
     '2026-07-06T21:41:52.304136', '2026-07-01 08:00:00', '2026-07-06 21:41:52'), -- Some times have a T.
    (26, '22222222-2222-4222-8222-222222222222', 5, 'across', null, null, null, null, null, null, null, null, null,
     null, null, 'phrase', 'new', 0, null, null, '2026-07-02 08:00:00', '2026-07-02 08:00:00');
insert into word_meanings values (1, 25, 7, 'kedi'), (2, 25, 1, 'cat');
insert into word_labels values (25, 3);
insert into topics values
    (17, '33333333-3333-4333-8333-333333333333', 9, 'Articoli', 'Belirli tanımlıklar', 'A2', 'learning', 0, null,
     null, 0, '2026-07-01 08:00:00');
insert into topic_labels values (17, 4);
insert into study_activities values
    -- 21:41 UTC is already the next day in Istanbul.
    (1, 'legacy-learn:word:25', 9, 'word', 'learn', 25, 'legacy:9:word:25', 0, 0, null, null,
     '2026-07-06 21:41:52.304136'),
    (2, 'legacy-review:1', 9, 'word', 'review', 25, 'legacy:9:word:25', 0, 1, null, null, '2026-07-07 07:00:00.000000'),
    (3, 'legacy-review:2', 9, 'word', 'review', 25, 'legacy:9:word:25', 0, 0, null, null, '2026-07-07 08:00:00.000000'),
    (4, 'lesson:18:8ec9aedd44eb414aac8aee79f72d841e', 9, 'word', 'review', 25, '11111111-1111-4111-8111-111111111111',
     2, 1, 4, 6, '2026-07-07 18:44:17'),
    (5, 'practice:1', 9, 'practice', 'writing', null, null, 0, 0, null, null, '2026-07-07 19:00:00'),
    (6, 'reading:9:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 9, 'practice', 'reading', null, null, 0, 0, null, null,
     '2026-07-07 19:30:00'),
    (7, 'practice:2', 9, 'practice', 'listening', null, null, 0, 0, null, null, '2026-07-07 19:40:00');
-- Python wrote JSON with escaped letters; the first reading is checked, the second graded at once, the others open.
insert into reading_history values
    (9, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Il gatto', 'il gatto', 'Il gatto è nero. Dorme sul divano.',
     'A1', 7, 2, 1,
     '[{"question": "Com\u0027\u00e8 il gatto?", "options": ["nero", "bianco"], "answer": 0, "explanation": "Metinde yaz\u0131yor.", "evidence": "Il gatto"},'
     || ' {"question": "Dove dorme?", "options": ["sul divano", "a letto"], "answer": 0, "explanation": "Divanda.", "evidence": "Dorme"}]',
     '[0, 1]', '[0, 1]', '2026-07-07 19:30:00.123456'),
    (9, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Vecchio', 'vecchio', 'Un testo vecchio.', null, 3, 1, 1,
     '[{"question": "Che testo?", "options": ["vecchio", "nuovo"], "answer": 0, "explanation": "Eski."}]',
     '[0]', null, '2026-07-05T10:00:00'),
    (5, 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Open', 'open', 'An open text.', 'B1', 3, 1, null,
     '[{"question": "Which text?", "options": ["open", "closed"], "answer": 0, "explanation": "A\u00e7\u0131k.", "evidence": "open"}]',
     '[null]', null, '2026-07-08 09:00:00'),
    -- Older Python versions kept the questions of an unanswered reading without any selections.
    (5, 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'No selections', 'no selections', 'A text.', 'A2', 2, 1, null,
     '[{"question": "What?", "options": ["text", "song"], "answer": 0, "explanation": "Metin.", "evidence": "text"}]',
     '[]', null, '2026-07-06 09:00:00'),
    (5, 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'No questions', 'no questions', 'Only text.', 'A2', 2, 0, null,
     '[]', '[]', null, '2026-07-06 08:00:00');
-- Kept: a writing, a chat without message ids, an analysed chat. Not taken: other areas and unfinished ones.
insert into practice_sessions values
    (1, 9, 'writing', 'completed', 5, '{"mode": "writing", "level": "", "topic": "", "writing_format": "essay", "word_ids": [], "parent_id": nul'
     || 'l, "input_material": "", "target": "Italian", "native": "Turkish", "words": [], "word_context": [], "topi'
     || 'cs": [], "topic_context": [], "draft": "Il mio gatto \u00e8 nero.", "messages": [], "versions": [{"text":'
     || ' "Il mio gatto", "feedback": {"summary": "K\u0131sa", "strengths": [], "improvements": ["Devam et"], "rev'
     || 'ision": "", "requirements": [{"requirement": "Hayvan\u0131n\u0131 anlat", "status": "met", "evidence": "g'
     || 'atto", "explanation": "Var"}], "task_status": "complete", "revision_needs_review": false}}], "active_mode'
     || 'l": "m", "assignment": {"title": "Il mio animale", "prompt": "Hayvan\u0131n\u0131 anlat.", "requirements"'
     || ': ["Hayvan\u0131n\u0131 anlat"]}, "saved_to_history": true, "history_title": "Il mio animale", "history_e'
     || 'xcerpt": "Il mio gatto \u00e8 nero.", "feedback": {"summary": "K\u0131sa", "strengths": [], "improvements'
     || '": ["Devam et"], "revision": "", "requirements": [{"requirement": "Hayvan\u0131n\u0131 anlat", "status": '
     || '"met", "evidence": "gatto", "explanation": "Var"}], "task_status": "complete", "revision_needs_review": f'
     || 'alse}}',
     null, '2026-07-07 19:00:00.500000', '2026-07-07 19:10:00'),
    (2, 9, 'chat', 'completed', 3, '{"mode": "chat", "level": "A2", "topic": "", "writing_format": null, "input_material": "", "target": "Ita'
     || 'lian", "native": "Turkish", "words": [], "word_context": [], "topics": [], "topic_context": [], "draft": '
     || '"", "messages": [{"role": "user", "text": "Ciao"}, {"role": "assistant", "text": "Ciao! Come stai?", "cor'
     || 'rection": "", "notes": []}], "versions": [], "active_model": "m", "saved_to_history": true, "history_titl'
     || 'e": "Ciao", "history_excerpt": "Ciao"}',
     null, '2026-07-06 10:00:00', '2026-07-06 10:05:00'),
    (3, 5, 'chat', 'completed', 6, '{"mode": "chat", "level": "A2", "topic": "", "writing_format": null, "input_material": "", "target": "Ita'
     || 'lian", "native": "Turkish", "words": [], "word_context": [], "topics": [], "topic_context": [], "draft": '
     || '"", "messages": [{"id": "u1", "role": "user", "text": "Ciao, ieri ero al mare."}, {"id": "p1", "role": "a'
     || 'ssistant", "text": "Che bello!"}], "versions": [{"text": "", "feedback": {"title": "Al mare", "summary": '
     || '"G\u00fczel", "strengths": [], "improvements": [], "revision": "", "evidence": [], "next_step": "Devam et'
     || '", "editorially_reviewed": true, "transcript_snapshot": "3c03193720d0e903c44fe3ae9f85b758919dcf8edf1bcfb1'
     || '0a166af6bec29940", "message_count": 1, "limited_sample": true}}], "active_model": "m", "saved_to_history"'
     || ': true, "history_title": "Al mare", "history_excerpt": "Ciao, ieri ero al mare.", "feedback": {"title": "'
     || 'Al mare", "summary": "G\u00fczel", "strengths": [], "improvements": [], "revision": "", "evidence": [], "'
     || 'next_step": "Devam et", "editorially_reviewed": true, "transcript_snapshot": "3c03193720d0e903c44fe3ae9f8'
     || '5b758919dcf8edf1bcfb10a166af6bec29940", "message_count": 1, "limited_sample": true}}',
     null, '2026-07-08 10:00:00', '2026-07-08 10:05:00'),
    (4, 9, 'speaking', 'completed', 2, '{"saved_to_history": true}',
     null, '2026-07-08 11:00:00', '2026-07-08 11:00:00'),
    (5, 9, 'writing', 'active', 2, '{"draft": "x"}',
     null, '2026-07-08 12:00:00', '2026-07-08 12:00:00');
