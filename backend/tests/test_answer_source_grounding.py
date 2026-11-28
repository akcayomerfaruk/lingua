"""A model reference cannot silently add requirements to the native prompt."""
import copy
import json

import pytest

from app.schemas.learning_path import AnswerJudgement, AnswerJudgementReview
from app.services import practice_ai
from app.services.answer_evaluation import judge
from test_learning_path import english, provider, new_word, start, action, judgement

CONTEXT = {'term':'an','sense':'bir','target':'English','native':'Turkish','level':'A1'}
ITEM = {'translation':'O, hayvan barınağından sevimli bir köpek sahiplendi.',
        'sentence':'She adopted an adorable puppy from the shelter.'}
ANSWER = 'He owned an adorable dog from the animal shelter.'


def proposed_feedback(puppy=False):
    value = judgement('try_again', 'Sahip olmak ve sahiplenmek farklı eylemlerdir.')
    value.update(corrected='He adopted an adorable dog from the animal shelter.', issues=[{
        'kind':'meaning','severity':'error','original':'owned','replacement':'adopted',
        'explanation':'Sahiplendi anlamını adopted ile ifade et.'}])
    if puppy:
        value['corrected'] = ITEM['sentence']
        value['issues'].append({'kind':'meaning','severity':'error','original':'dog','replacement':'puppy',
            'explanation':'Köpek için puppy kullanmalısın.'})
    return value


def test_unjustified_subtype_and_pronoun_are_repaired_before_feedback_is_used(monkeypatch):
    calls=[]; generations=[]
    def generate(chain,prompt,schema,**options):
        payload=json.loads(prompt);calls.append((chain,schema,payload,options))
        if schema == AnswerJudgementReview:
            bad=payload['feedback']['corrected']==ITEM['sentence']
            return {'valid':not bad,'issues':['The source says dog without age and does not specify gender; preserve dog and He.'] if bad else []},'selected'
        generations.append(payload)
        return proposed_feedback(puppy=len(generations)==1),'selected'
    monkeypatch.setattr(practice_ai,'generate',generate)
    result,_=judge({'models':['selected']},CONTEXT,ITEM,ANSWER)
    assert result['verdict']=='try_again'
    assert result['corrected']=='He adopted an adorable dog from the animal shelter.'
    assert [issue['original'] for issue in result['issues']]==['owned']
    assert len(calls)==4
    reviews=[payload for _,schema,payload,_ in calls if schema==AnswerJudgementReview]
    assert all('expected' not in payload and 'reference' not in payload for payload in reviews)
    assert all(payload['translation']==ITEM['translation'] and payload['answer']==ANSWER for payload in reviews)
    assert 'source says dog' in generations[1]['repair']['issues'][0]
    assert all(chain=={'models':['selected']} for chain,_,_,_ in calls)


def test_unsupported_feedback_never_becomes_a_student_mistake(monkeypatch):
    calls=[]
    def generate(chain,prompt,schema,**options):
        calls.append(schema)
        if schema==AnswerJudgementReview:return {'valid':False,'issues':['Unsupported source restriction.']},'selected'
        return proposed_feedback(puppy=True),'selected'
    monkeypatch.setattr(practice_ai,'generate',generate)
    result,model=judge({},CONTEXT,ITEM,ANSWER)
    assert result['verdict']=='uncertain' and result['issues']==[] and result['corrected']==''
    assert model is None and len(calls)==4


@pytest.mark.parametrize('translation,requires_puppy',[
    (ITEM['translation'],False),
    ('O, barınaktan sevimli bir yavru köpek sahiplendi.',True),
])
def test_valid_meaning_errors_still_require_correction(monkeypatch,translation,requires_puppy):
    value=proposed_feedback(puppy=requires_puppy)
    if requires_puppy:
        value['corrected']='He adopted an adorable puppy from the animal shelter.'
        value['issues'][-1]['explanation']='Kaynakta yavru köpek dendiği için yaş anlamını koru.'
    def generate(chain,prompt,schema,**options):
        if schema==AnswerJudgementReview:
            assert json.loads(prompt)['translation']==translation
            return {'valid':True,'issues':[]},'selected'
        return copy.deepcopy(value),'selected'
    monkeypatch.setattr(practice_ai,'generate',generate)
    result,_=judge({},CONTEXT,{**ITEM,'translation':translation},ANSWER)
    assert result['verdict']=='try_again' and result['checks']['meaning']=='incomplete'
    assert len(result['issues'])==(2 if requires_puppy else 1)
    assert ('puppy' in result['corrected'])==requires_puppy


def test_unjustified_rejection_can_be_repaired_into_a_valid_alternative(monkeypatch):
    generated=[]
    def generate(chain,prompt,schema,**options):
        if schema==AnswerJudgementReview:
            return {'valid':False,'issues':['Dog and He are valid choices for this source.']},'selected'
        generated.append(json.loads(prompt))
        if len(generated)==1:
            value=proposed_feedback(puppy=True);value['issues']=value['issues'][1:]
            return value,'selected'
        return judgement('valid_alternative','Kaynak anlamı doğru ifade edilmiş.'),'selected'
    monkeypatch.setattr(practice_ai,'generate',generate)
    result,_=judge({},CONTEXT,ITEM,'He adopted an adorable dog from the animal shelter.')
    assert result['verdict']=='valid_alternative' and result['issues']==[]
    assert len(generated)==2 and generated[1]['repair']['issues']


@pytest.mark.parametrize('source,reference,answer,kind,grammar',[
    ('O, bahçede eski bir sandalyeyi boyadı.','She painted an old chair in the garden.',
     'he painted an old chair in the garden.','grammar','incorrect'),
    ('O, parkta eski bir madeni para buldu.','He found an old coin in the park.',
     'She found an old coin in the park.','meaning','correct'),
])
def test_reported_pronoun_choices_are_not_reference_only_errors(monkeypatch,source,reference,answer,kind,grammar):
    calls=[]
    def generate(chain,prompt,schema,**options):
        data=json.loads(prompt);calls.append(schema)
        if schema==AnswerJudgementReview:
            assert data['translation']==source and data['answer']==answer
            assert 'expected' not in data
            return {'valid':False,'issues':['The source O leaves gender unspecified; preserve the learner pronoun.']},'selected'
        if 'repair' in data:
            assert data['repair']['issues']
            return judgement('valid_alternative','Kaynak anlamı ve yapı doğru.'),'selected'
        value=judgement('try_again','Zamir referansla aynı değil.')
        value['checks'].update(meaning='different' if kind=='meaning' else 'complete',grammar=grammar)
        value.update(corrected=reference,issues=[{'kind':kind,'severity':'error',
            'original':answer.split()[0],'replacement':reference.split()[0],
            'explanation':'Referanstaki zamiri kullan.'}])
        return value,'selected'
    monkeypatch.setattr(practice_ai,'generate',generate)
    result,_=judge({},CONTEXT,{'translation':source,'sentence':reference},answer)
    assert result['verdict']=='valid_alternative'
    assert result['issues']==[] and result['corrected']==''
    assert calls==[AnswerJudgement,AnswerJudgementReview,AnswerJudgement]


def test_a_valid_generic_noun_and_gender_choice_are_not_canonical_mismatches(monkeypatch):
    answer='He adopted an adorable dog from the animal shelter.'
    monkeypatch.setattr(practice_ai,'generate',lambda *a,**kw:(judgement('valid_alternative','Anlam ve yapı doğru.'),'selected'))
    result,_=judge({},CONTEXT,ITEM,answer)
    assert result['verdict']=='valid_alternative' and result['checks']['meaning']=='complete'


@pytest.mark.parametrize('review',[
    {'valid':True,'issues':['This correction is unsupported.']},
    {'valid':True},
])
def test_malformed_or_contradictory_review_never_approves_feedback(monkeypatch,review):
    def generate(chain,prompt,schema,**options):
        return (review if schema==AnswerJudgementReview else proposed_feedback()),'selected'
    monkeypatch.setattr(practice_ai,'generate',generate)
    result,_=judge({},CONTEXT,ITEM,ANSWER)
    assert result['verdict']=='uncertain'


def test_reviewer_outage_does_not_fall_back_to_unverified_feedback(monkeypatch):
    def generate(chain,prompt,schema,**options):
        if schema==AnswerJudgementReview:raise practice_ai.AIUnavailable('quota_exceeded')
        return proposed_feedback(),'selected'
    monkeypatch.setattr(practice_ai,'generate',generate)
    with pytest.raises(practice_ai.AIUnavailable,match='quota_exceeded'):
        judge({},CONTEXT,ITEM,ANSWER)


def test_unverified_feedback_preserves_counters_and_records_the_actual_task(client,english,provider,monkeypatch):
    from app.main import app
    from app.database import get_db
    from app.models.learning_path import ContextLesson
    monkeypatch.setattr('app.crud.learning_path.DEVELOPMENT_STAGE_SWITCH',True)
    lesson=action(client,english,start(client,english,new_word(client,english)),'next').json()
    lesson=action(client,english,lesson,'dev_write').json()
    task=lesson['exercise']['translation']
    original=practice_ai.generate
    def generate(chain,prompt,schema,**options):
        if schema==AnswerJudgementReview:return {'valid':False,'issues':['Unjustified requirement.']},'selected'
        if schema==AnswerJudgement:return proposed_feedback(puppy=True),'selected'
        return original(chain,prompt,schema,**options)
    monkeypatch.setattr(practice_ai,'generate',generate)
    result=action(client,english,lesson,'answer',answer=ANSWER)
    assert result.status_code==200,result.text
    result=result.json()
    assert result['feedback']['verdict']=='uncertain'
    assert result['mistakes']==result['recall_attempts']==0 and result['progress']==[0,0]
    assert result['exercise']['question_id']==lesson['exercise']['question_id']
    assert result['exercise']['result'] is None
    dependency=app.dependency_overrides[get_db]();db=next(dependency)
    record=copy.deepcopy(db.get(ContextLesson,lesson['id']).attempts[-1]);dependency.close()
    assert record['question']['translation']==task and record['answer']==ANSWER
    assert record['feedback']['verdict']=='uncertain'
    assert record['question']['reference'] and record['question']['attempt_id']==lesson['attempt_id']
    reset=action(client,english,result,'restart')
    assert reset.status_code==200
    dependency=app.dependency_overrides[get_db]();db=next(dependency)
    saved=next(copy.deepcopy(item) for item in db.get(ContextLesson,lesson['id']).attempts if item.get('request_id')==record['request_id'])
    dependency.close()
    assert saved==record
