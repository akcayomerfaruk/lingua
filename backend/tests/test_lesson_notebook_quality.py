import copy
import json

import pytest

from app.schemas.learning_path import AnswerJudgement, AnswerJudgementReview, LessonQualityReview
from app.services import practice_ai
from app.services.answer_evaluation import judge, sentence_hint, verified_structure_hint
from test_learning_path import english, provider, new_word, start, action, ordered_indexes, ARRANGE, WRITE, CONTENT, judgement, editorial_review

CONTEXT = {'term':'example','sense':'örnek','target':'English','native':'Turkish','level':'A1'}
ITEM = {'sentence':'This is a clear example.','translation':'Bu net bir örnek.'}


def reviewed_value(monkeypatch, value):
    monkeypatch.setattr(practice_ai,'generate',lambda chain,prompt,schema,**kw:
        ({'valid':True,'issues':[]} if schema == AnswerJudgementReview else copy.deepcopy(value),'selected'))


def test_contradictory_missing_meaning_is_repaired_once_then_never_scores(monkeypatch):
    contradictory = judgement('valid_alternative', 'Net anlamı eksik.')
    contradictory['checks']['meaning'] = 'incomplete'
    calls = []
    def generate(chain, prompt, schema, **kwargs):
        calls.append((chain, json.loads(prompt), kwargs))
        return copy.deepcopy(contradictory), 'selected'
    monkeypatch.setattr(practice_ai,'generate',generate)
    result, _ = judge({'models':['selected']}, CONTEXT, ITEM, 'This is an example')
    assert result['verdict'] == 'uncertain'
    assert len(calls) == 2 and 'repair' in calls[1][1]
    assert calls[0][0] == calls[1][0] == {'models':['selected']}
    assert 'EVERY meaningful detail' in calls[0][2]['system_instruction']


def test_missing_meaning_gets_specific_structured_correction(monkeypatch):
    value = judgement()
    value.update(corrected=ITEM['sentence'], issues=[{'kind':'meaning','severity':'error','original':'',
        'replacement':'clear','explanation':'Net anlamını sıfatla karşıla.'}])
    reviewed_value(monkeypatch, value)
    result, _ = judge({},CONTEXT,ITEM,'This is an example')
    assert result['verdict'] == 'try_again' and result['issues'][0]['replacement'] == 'clear'


def test_small_spelling_note_is_accepted_with_corrected_text(monkeypatch):
    value = judgement('correct','Anlam ve yapı doğru.')
    value.update(corrected='Show me another example.', issues=[{'kind':'spelling','severity':'note',
        'original':'ecample','replacement':'example','explanation':'Küçük bir harf hatası.'}])
    value['checks']['grammar'] = 'minor_error'
    reviewed_value(monkeypatch, value)
    result, _ = judge({},CONTEXT,ITEM,'show me another ecample')
    assert result['verdict'] == 'correct' and result['corrected'] == 'Show me another example.'


def test_spelling_severity_cannot_override_complete_meaning_and_correct_structure(monkeypatch):
    value=judgement('valid_alternative','Yazım notu.')
    value.update(verdict='try_again',corrected='Show me another example.',issues=[{'kind':'spelling','severity':'error',
        'original':'ecample','replacement':'example','explanation':'Doğru yazımı example.'}])
    value['checks']['grammar']='minor_error'
    reviewed_value(monkeypatch, value)
    result,_=judge({},CONTEXT,ITEM,'show me another ecample')
    assert result['verdict']=='valid_alternative' and result['issues'][0]['severity']=='note'


def test_meaning_changing_spelling_is_never_a_tolerated_note(monkeypatch):
    value=judgement('try_again','Anlam farklı.')
    value['checks']['meaning']='different'
    value.update(corrected='Tengo un año.',issues=[{'kind':'spelling','severity':'error',
        'original':'ano','replacement':'año','explanation':'Bu iki sözcüğün anlamı farklı.'}])
    reviewed_value(monkeypatch, value)
    result,_=judge({},CONTEXT,ITEM,'Tengo un ano.')
    assert result['verdict']=='try_again' and result['issues'][0]['severity']=='error'


def test_uncertain_writing_does_not_spend_the_first_attempt(client,english,provider,monkeypatch):
    monkeypatch.setattr('app.crud.learning_path.DEVELOPMENT_STAGE_SWITCH',True)
    lesson = action(client,english,start(client,english,new_word(client,english)),'next').json()
    lesson = action(client,english,lesson,'dev_write').json()
    monkeypatch.setattr(practice_ai,'generate',lambda *a,**kw:(judgement('uncertain','Belirsiz.'),'selected'))
    uncertain = action(client,english,lesson,'answer',answer='You do play chess.').json()
    assert uncertain['recall_attempts'] == 0 and uncertain['progress'] == [0,0]
    correct = action(client,english,uncertain,'answer',answer=WRITE[0]).json()
    assert correct['recall_attempts'] == correct['recall_correct'] == 1


def test_generated_alternative_cannot_bypass_the_judge(client,english,provider,monkeypatch):
    from app.main import app
    from app.database import get_db
    from app.models.learning_path import ContextLesson
    monkeypatch.setattr('app.crud.learning_path.DEVELOPMENT_STAGE_SWITCH',True)
    lesson = action(client,english,start(client,english,new_word(client,english)),'next').json()
    lesson = action(client,english,lesson,'dev_write').json()
    dep=app.dependency_overrides[get_db]();db=next(dep)
    row=db.get(ContextLesson,lesson['id']);content=copy.deepcopy(row.content)
    content['run']['queues'][1][0]['accepted'].append('Completely unrelated.')
    row.content=content;db.commit();dep.close()
    checked = action(client,english,lesson,'answer',answer='Completely unrelated.').json()
    assert checked['progress'] == [0,0] and checked['feedback']['verdict'] == 'try_again'


def test_unreviewed_legacy_reference_is_not_an_unchecked_scoring_shortcut(client,english,provider):
    from app.main import app
    from app.database import get_db
    from app.models.learning_path import ContextLesson
    lesson=action(client,english,start(client,english,new_word(client,english)),'next').json()
    dep=app.dependency_overrides[get_db]();db=next(dep)
    row=db.get(ContextLesson,lesson['id']);content=copy.deepcopy(row.content)
    content['run']['queues'][0][0].pop('quality_policy')
    row.content=content;db.commit();dep.close()
    checked=action(client,english,lesson,'answer',token_indexes=ordered_indexes(lesson,ARRANGE[0])).json()
    assert checked['feedback']['verdict']=='try_again' and checked['progress']==[0,0]


def test_hint_and_answer_reveal_have_distinct_counts(client,english,provider):
    lesson=action(client,english,start(client,english,new_word(client,english)),'next').json()
    lesson=action(client,english,lesson,'help').json()
    lesson=action(client,english,lesson,'help').json()
    lesson=action(client,english,lesson,'reveal').json()
    assert lesson['hints_used'] == lesson['answers_revealed'] == 1
    assert lesson['assisted'] == 2 and lesson['progress'] == [0,0]


def test_legacy_run_without_identity_has_a_stable_question_id(client,english,provider):
    from app.main import app
    from app.database import get_db
    from app.models.learning_path import ContextLesson
    lesson=action(client,english,start(client,english,new_word(client,english)),'next').json()
    dep=app.dependency_overrides[get_db]();db=next(dep)
    row=db.get(ContextLesson,lesson['id']);content=copy.deepcopy(row.content)
    content['run'].pop('id');row.content=content;db.commit();dep.close()
    loaded=client.get(f"/languages/{english}/learning-path/lessons/{lesson['id']}").json()
    hinted=action(client,english,loaded,'help').json()
    assert loaded['exercise']['question_id']==hinted['exercise']['question_id']


def test_editor_rejects_bad_translation_and_gets_one_repair(client,english,provider,monkeypatch):
    original=practice_ai.generate;reviews=[];repairs=[]
    def generate(chain,prompt,schema,**kwargs):
        if schema == LessonQualityReview:
            reviews.append(prompt)
            return editorial_review(prompt,len(reviews)>1,[] if len(reviews)>1 else ['write[0].translation has a typo.']),'selected'
        if 'repair' in json.loads(prompt):repairs.append(json.loads(prompt)['repair'])
        return original(chain,prompt,schema,**kwargs)
    monkeypatch.setattr(practice_ai,'generate',generate)
    lesson=start(client,english,new_word(client,english))
    assert lesson['content']['content_policy'] == 3
    assert len(reviews) == 2 and len(repairs) == 1
    assert 'write[0].translation' in repairs[0]['issues'][0]


def test_editorial_copyedits_are_applied_only_to_native_fields(client,english,provider,monkeypatch):
    original=practice_ai.generate
    def generate(chain,prompt,schema,**kwargs):
        if schema == LessonQualityReview:
            value=editorial_review(prompt)
            value['native_texts'][0]='Örnek kelimesi of edatıyla kullanılabilir.'
            return value,'selected'
        return original(chain,prompt,schema,**kwargs)
    monkeypatch.setattr(practice_ai,'generate',generate)
    lesson=start(client,english,new_word(client,english))
    assert lesson['content']['teaching']['overview']=='Örnek kelimesi of edatıyla kullanılabilir.'
    lesson=action(client,english,lesson,'next').json()
    assert sorted(lesson['exercise']['tokens'])==sorted(ARRANGE[0].split())


def test_incomplete_native_review_cannot_shift_translations_between_fields(client,english,provider,monkeypatch):
    original=practice_ai.generate
    def generate(chain,prompt,schema,**kwargs):
        if schema == LessonQualityReview:
            value=editorial_review(prompt);value['native_texts']=value['native_texts'][:-1]
            return value,'selected'
        return original(chain,prompt,schema,**kwargs)
    monkeypatch.setattr(practice_ai,'generate',generate)
    response=client.post(f'/languages/{english}/learning-path/lessons',json={'word_id':new_word(client,english)})
    assert response.status_code==503
    assert client.get(f'/languages/{english}/learning-path/lessons').json()==[]


def test_rejected_editorial_material_never_creates_a_lesson(client,english,provider,monkeypatch):
    original=practice_ai.generate
    def generate(chain,prompt,schema,**kwargs):
        if schema == LessonQualityReview:return editorial_review(prompt,False,['Wrong topic structure.']),'selected'
        return original(chain,prompt,schema,**kwargs)
    monkeypatch.setattr(practice_ai,'generate',generate)
    wid=new_word(client,english)
    response=client.post(f'/languages/{english}/learning-path/lessons',json={'word_id':wid})
    assert response.status_code == 503
    assert client.get(f'/languages/{english}/learning-path/lessons').json() == []
    assert client.get(f'/languages/{english}/words/{wid}').json()['learning_status'] == 'new'


def test_examples_and_exercises_cannot_duplicate_each_other(client,english,provider,monkeypatch):
    value=copy.deepcopy(CONTENT);value['examples'][0]['sentence']=ARRANGE[0]
    monkeypatch.setattr(practice_ai,'generate',lambda *a,**kw:(copy.deepcopy(value),'selected'))
    response=client.post(f'/languages/{english}/learning-path/lessons',json={'word_id':new_word(client,english)})
    assert response.status_code == 503


@pytest.mark.parametrize('outage',[False,True])
def test_old_content_upgrade_preserves_open_answer_and_schedule(client,english,provider,monkeypatch,outage):
    from app.main import app
    from app.database import get_db
    from app.models.learning_path import ContextLesson
    lesson=action(client,english,start(client,english,new_word(client,english)),'next').json()
    lesson=action(client,english,lesson,'answer',token_indexes=ordered_indexes(lesson,ARRANGE[0])).json()
    dep=app.dependency_overrides[get_db]();db=next(dep)
    row=db.get(ContextLesson,lesson['id']);value=copy.deepcopy(row.content);value.pop('content_policy');row.content=value;db.commit();dep.close()
    original=practice_ai.generate
    def generate(chain,prompt,schema,**kwargs):
        if outage:raise practice_ai.AIUnavailable('provider_unavailable')
        if schema == LessonQualityReview:return editorial_review(prompt),'selected'
        result=copy.deepcopy(CONTENT)
        for item in result['examples']+result['arrange']+result['write']:
            item['sentence']=item['sentence'].rstrip('.')+' again.'
            if 'accepted' in item:item['accepted']=[item['sentence']]
        return result,'selected'
    monkeypatch.setattr(practice_ai,'generate',generate)
    opened=client.post(f"/languages/{english}/learning-path/lessons/{lesson['id']}/open", json={} if outage else {"refresh_content":True}).json()
    assert opened['progress'] == lesson['progress']
    assert opened['exercise'] == lesson['exercise']
    assert opened['next_review'] == lesson['next_review']
    assert opened['feedback'] == lesson['feedback']
    if outage:
        assert opened['content_upgrade_pending'] and opened['revision'] == lesson['revision']
    else:
        assert opened['content']['content_policy'] == 3
        monkeypatch.setattr(practice_ai,'generate',original)
        advanced=action(client,english,opened,'next').json()
        assert 'again.' in advanced['exercise']['tokens']


@pytest.mark.parametrize('sentence',['I have a bath every evening.','She has a cold.'])
def test_have_idioms_are_not_labelled_as_possession(sentence):
    assert verified_structure_hint({'target':'English','native':'Turkish'},sentence) is None


def test_hint_answer_leak_is_checked_across_all_structured_fields(monkeypatch):
    monkeypatch.setattr(practice_ai,'generate',lambda *a,**kw:({'hint':'Önce We need',
        'steps':['Sonra to visit','Ardından the bank.'],'note':''},'selected'))
    with pytest.raises(practice_ai.AIUnavailable):
        sentence_hint({},CONTEXT,{'sentence':'We need to visit the bank.','translation':'Bankaya gitmemiz gerekiyor.'})


def test_teacher_instruction_has_a_separate_provider_role(monkeypatch):
    sent=[]
    def request(chain,payload,parse,active=None,**kwargs):
        sent.append(payload)
        return {},'selected'
    monkeypatch.setattr(practice_ai,'request',request)
    practice_ai.generate({},'{"term":"example"}',AnswerJudgement,system_instruction='Teacher rules')
    assert sent[0]['systemInstruction']['parts'][0]['text'] == 'Teacher rules'
    assert sent[0]['contents'][0]['parts'][0]['text'] == '{"term":"example"}'
