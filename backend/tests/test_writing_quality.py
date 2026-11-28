import pytest
from pydantic import ValidationError

from app.schemas.practice import WritingTask
from app.services import practice_ai, writing_quality
from app.services.writing_feedback import checked_feedback
from writing_helpers import task, provider


@pytest.mark.parametrize('value', [
    {'title':'','prompt':'Write.','requirements':['Describe it.']},
    {'title':'Task','prompt':'   ','requirements':['Describe it.']},
    {'title':'Task','prompt':'Write.','requirements':[' ']},
])
def test_blank_task_text_is_invalid(value):
    with pytest.raises(ValidationError):
        WritingTask.model_validate(value)


def test_hint_contains_the_actual_task_and_latest_draft(client,language,monkeypatch):
    prompts=[]
    def generate(chain,prompt,schema,**kwargs):
        prompts.append((schema.__name__,prompt,kwargs))
        return provider(chain,prompt,schema,**kwargs)
    monkeypatch.setattr(practice_ai,'generate',generate)
    path=f"/languages/{language['id']}/practice"
    row=client.post(path,json={'mode':'writing'}).json()
    url=f"{path}/{row['id']}/actions"
    row=client.post(url,json={'action':'generate','revision':0}).json()
    row=client.post(url,json={'action':'draft','revision':row['revision'],'text':'I enjoy reading in my bedroom.'}).json()
    assert client.post(url,json={'action':'hint','revision':row['revision']}).status_code == 200
    assert task()['title'] in prompts[-1][1] and 'I enjoy reading in my bedroom.' in prompts[-1][1]
    assert 'native language' in prompts[-1][1] and prompts[-1][2]['system_instruction']


def test_own_writing_has_no_implicit_level_but_accepts_explicit_target(client,language):
    path=f"/languages/{language['id']}/practice"
    row=client.post(path,json={'mode':'writing','material':'A carefully reasoned argument.'}).json()
    assert row['state']['level'] == ''
    assert 'level' not in writing_quality.context(row['state'])
    row=client.post(path,json={'mode':'writing','material':'A carefully reasoned argument.','level':'B2'}).json()
    assert writing_quality.context(row['state'])['level'] == 'B2'


@pytest.mark.parametrize('initial_status', ['met','missing'])
def test_editor_rechecks_both_met_and_missing_and_preserves_language_strengths(monkeypatch, initial_status):
    source='I enjoy reading books every day.' if initial_status == 'met' else 'I enjoy reading books in my bedroom after school every day.'
    assignment={'requirements':['Explain where you read.','Write between 50 and 80 words.']}
    def generate(chain,prompt,schema,**kwargs):
        value={'summary':'A clear statement.','strengths':['Your location phrase is clear.'],'improvements':[],
            'revision':'','requirements':[
                {'requirement':assignment['requirements'][0],'status':initial_status,'evidence':source if initial_status=='met' else '', 'explanation':'Draft decision.'},
                {'requirement':assignment['requirements'][1],'status':'met','evidence':source,'explanation':'Draft count.'}]}
        if schema.__name__=='WritingAudit':
            assert 'Recheck BOTH met and missing' in prompt
            value.update(valid=True, revision_faithful='preserved')
            value['requirements'][0].update(status='missing' if initial_status=='met' else 'met',evidence='' if initial_status=='met' else 'in my bedroom',explanation='Independent source check.')
        return value,'test'
    monkeypatch.setattr(practice_ai,'generate',generate)
    result,_=writing_quality.evaluate({'models':['test']},{'target':'English','assignment':assignment},source)
    assert result['requirements'][0]['status']==('missing' if initial_status=='met' else 'met')
    assert result['requirements'][1]['status']=='missing'
    assert result['requirements'][1]['measurement']['count']==len(source.split())
    assert result['task_status']=='incomplete' and result['strengths']


def test_invented_lowercase_detail_is_withheld_by_semantic_review(monkeypatch):
    def generate(chain,prompt,schema,**kwargs):
        value={'summary':'Review','strengths':[],'improvements':[],'revision':'I enjoy reading with my sister.'}
        if schema.__name__=='WritingAudit':
            value.update(valid=True,revision_faithful='changed')
        return value,'test'
    monkeypatch.setattr(practice_ai,'generate',generate)
    result,_=writing_quality.evaluate({'models':['test']},{'target':'English'},'I enjoy reading.')
    assert result['revision']=='' and result['revision_withheld']


def test_correction_quotes_are_source_bound():
    value={'summary':'Review','strengths':[],'improvements':[],'revision':'',
        'corrections':[{'quote':'Invented sentence','suggestion':'Fixed','explanation':'Reason','kind':'error'}]}
    with pytest.raises(practice_ai.AIUnavailable):
        checked_feedback(value,'I enjoy reading.',None,'English')


def test_empty_writing_never_calls_provider(client,language,monkeypatch):
    def fail(*args,**kwargs):
        raise AssertionError('Empty text must not spend provider quota')
    monkeypatch.setattr(practice_ai,'generate',fail)
    path=f"/languages/{language['id']}/practice"
    row=client.post(path,json={'mode':'writing'}).json()
    assert client.post(f"{path}/{row['id']}/actions",json={'action':'evaluate','revision':0}).status_code==400


def test_review_failure_preserves_draft_and_does_not_store_unreviewed_feedback(client,language,monkeypatch):
    def generate(chain,prompt,schema,**kwargs):
        if schema.__name__=='WritingAudit':
            raise practice_ai.AIUnavailable('quota_exceeded')
        return {'summary':'Review','strengths':[],'improvements':[],'revision':''},'test'
    monkeypatch.setattr(practice_ai,'generate',generate)
    path=f"/languages/{language['id']}/practice"
    row=client.post(path,json={'mode':'writing','material':'My own draft.'}).json()
    url=f"{path}/{row['id']}"
    response=client.post(url+'/actions',json={'action':'evaluate','revision':0})
    assert response.status_code==503
    stored=client.get(url).json()
    assert stored['state']['draft']=='My own draft.' and not stored['state']['versions']
    assert 'feedback' not in stored['state'] and stored['revision']==0


def test_structured_task_repairs_once_and_never_persists_invalid_details(monkeypatch):
    calls=[]
    def generate(chain,prompt,schema,**kwargs):
        calls.append(schema.__name__)
        assert kwargs['response_schema'] and kwargs['system_instruction']
        if schema.__name__=='ContentReview': return {'valid':True,'issues':[]},'test'
        value=task()
        if len(calls)==1: value['min_words']=90
        return value,'test'
    monkeypatch.setattr(practice_ai,'generate',generate)
    result,_=writing_quality.task({'models':['test']},{'target':'English','native':'Turkish'})
    assert result['min_words']==10
    assert calls==['NewWritingTask','NewWritingTask','ContentReview']
