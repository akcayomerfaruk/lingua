import pytest
from app.services import practice_ai
from chat_helpers import provider


@pytest.fixture
def speaking(client, language, monkeypatch):
    prompts=[]
    def generate(chain,prompt,schema,**kwargs):
        prompts.append((prompt,kwargs))
        return provider(chain,prompt,schema,**kwargs)
    monkeypatch.setattr(practice_ai,'generate',generate)
    monkeypatch.setattr(practice_ai,'live_token',lambda model,instruction: {'token':'synthetic','model':model,'instruction':instruction})
    path=f"/languages/{language['id']}/practice"
    session=client.post(path,json={'mode':'speaking'}).json()
    def act(action,**extra):
        nonlocal session
        r=client.post(f"{path}/{session['id']}/actions",json={'action':action,'revision':session['revision'],**extra})
        if r.is_success:session=r.json()
        return r
    return path,session,act,prompts


def test_speech_records_keep_order_ids_and_revisions(client,speaking):
    _,_,act,_=speaking
    act('transcript',message_id='second',sequence=1,role='assistant',text='Second answer.')
    result=act('transcript',message_id='first',sequence=0,text='First answer.',request_id='retry-first').json()
    assert [m['id'] for m in result['state']['messages']]==['first','second']
    assert all(m['created_at'] and m['source']=='speech_recognition' for m in result['state']['messages'])
    result=act('transcript',message_id='first',sequence=0,text='First answer, completed.',message_revision=2).json()
    assert len(result['state']['messages'])==2
    result=act('transcript',message_id='first',sequence=0,text='Late old packet.',message_revision=1).json()
    assert result['state']['messages'][0]['text']=='First answer, completed.'
    assert act('transcript',message_id='collision',sequence=0,text='Another record.').status_code==400


@pytest.mark.parametrize('role,status',[('assistant','final'),('user','partial')])
def test_no_assessment_without_completed_student_speech(speaking,role,status):
    _,_,act,prompts=speaking
    act('transcript',text='A fragment.',role=role,transcript_status=status)
    assert act('evaluate',text='Client override must not be graded.').status_code==400
    assert not prompts


def test_review_uses_transcript_not_audio_and_becomes_stale(speaking):
    _,_,act,prompts=speaking
    act('transcript',message_id='user',sequence=0,text='I like walking with my friends.')
    result=act('evaluate').json()
    assert not result['state']['feedback_stale']
    assert 'NOT audio' in prompts[-2][0] and 'pronunciation' in prompts[-1][0]
    assert result['state']['feedback']['revision']==''
    result=act('transcript',message_id='reply',sequence=1,text='That sounds fun.',role='assistant').json()
    assert result['state']['feedback_stale']


def test_edit_retains_original_marks_review_stale_and_blocks_late_asr(speaking):
    _,_,act,_=speaking
    act('transcript',message_id='user',sequence=0,text='I like working in the park.')
    act('evaluate')
    value=act('revise_transcript',message_id='user',text='I like walking in the park.').json()
    row=value['state']['messages'][0]
    assert row['original_text']=='I like working in the park.' and row['edited']
    assert row['message_revision']==2 and value['state']['feedback_stale']
    value=act('transcript',message_id='user',sequence=0,message_revision=3,text='A late recognizer update.').json()
    assert value['state']['messages'][0]['text']=='I like walking in the park.'


def test_live_context_is_complete_and_conversational(speaking,client):
    path,session,act,_=speaking
    for i in range(105):value=act('transcript',message_id=str(i),sequence=i,text=f'Speech record {i}.').json()
    assert len(value['state']['messages'])==105
    model=client.get('/settings/ai').json()['live']['models'][0]
    response=client.post(f"{path}/{session['id']}/live-token",params={'model':model}).json()
    assert response['has_history']
    assert 'Speech record 0.' in response['instruction'] and 'Speech record 104.' in response['instruction']
    assert 'writing_format' not in response['instruction'] and 'conversation partner' in response['instruction']


def test_speech_lookup_binds_to_message_revision(client,speaking,monkeypatch):
    from app.crud import reading
    path,session,act,_=speaking
    act('transcript',message_id='word-source',sequence=0,text='I like reading books.')
    monkeypatch.setattr(reading,'explain',lambda db,cid,data,**kwargs:{'source':data.passage,'selection':data.selection})
    url=f"{path}/{session['id']}/explain"
    body={'message_id':'word-source','selection':'reading','start':7,'end':14,'message_revision':1}
    assert client.post(url,json=body).json()['source']=='I like reading books.'
    act('revise_transcript',message_id='word-source',text='I like reading stories.')
    assert client.post(url,json=body).status_code==409
    assert client.post(url,json={**body,'message_revision':2}).is_success


def test_archived_speaking_can_be_reviewed_but_not_edited(client,speaking):
    path,_,act,_=speaking
    act('transcript',text='Hello.')
    act('transcript',text='I enjoy spending time in the park.')
    receipt=act('archive_finish',speaking_duration_ms=95000).json()
    url=f"{path}/{receipt['archive_id']}"
    saved=client.get(url).json()
    assert saved['state']['history_title']=='I enjoy spending time in the park.'
    assert saved['state']['speaking_duration_ms']==95000
    assert client.get(path+'/history-page?mode=speaking').json()['items'][0]['speaking_duration_ms']==95000
    result=client.post(url+'/actions',json={'revision':saved['revision'],'action':'evaluate'})
    assert result.is_success and result.json()['state']['feedback']['editorially_reviewed']
    assert client.post(url+'/actions',json={'revision':result.json()['revision'],'action':'revise_transcript','message_id':saved['state']['messages'][0]['id'],'text':'Changed'}).status_code==409


def test_speaking_expression_reuses_reviewed_notebook_save(client,language,speaking,monkeypatch):
    from test_reading import fake_provider,TEXT
    path,session,act,_=speaking
    act('transcript',message_id='source',sequence=0,text=TEXT)
    fake_provider(monkeypatch)
    start=TEXT.index('gave up')
    r=client.post(f"{path}/{session['id']}/explain",json={'message_id':'source','selection':'gave up','start':start,'end':start+7,'message_revision':1})
    assert r.is_success and r.json()['reliable']
    reading=f"/languages/{language['id']}/reading"
    prepared=client.post(reading+'/prepare',json={'token':r.json()['token']})
    assert prepared.is_success
    saved=client.post(reading+'/save',json={'tokens':[prepared.json()['token']]})
    assert saved.is_success and saved.json()['saved'][0]['kind']=='phrase'
