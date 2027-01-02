-- An entry only carries labels of its own notebook and kind. The server checks this as well; here it also
-- holds for rows that are written past the server. Entries and labels never move to another notebook.
create function check_word_label() returns trigger
    language plpgsql as
$$
begin
    if not exists (select 1 from words w join labels l on l.notebook_id = w.notebook_id and l.scope = 'WORD'
                   where w.id = new.word_id and l.id = new.label_id) then
        raise exception 'label % does not belong to the notebook of word %', new.label_id, new.word_id
            using errcode = 'check_violation';
    end if;
    return null;
end
$$;

create function check_topic_label() returns trigger
    language plpgsql as
$$
begin
    if not exists (select 1 from topics t join labels l on l.notebook_id = t.notebook_id and l.scope = 'TOPIC'
                   where t.id = new.topic_id and l.id = new.label_id) then
        raise exception 'label % does not belong to the notebook of topic %', new.label_id, new.topic_id
            using errcode = 'check_violation';
    end if;
    return null;
end
$$;

create trigger word_labels_same_notebook after insert or update on word_labels
    for each row execute function check_word_label();
create trigger topic_labels_same_notebook after insert or update on topic_labels
    for each row execute function check_topic_label();
