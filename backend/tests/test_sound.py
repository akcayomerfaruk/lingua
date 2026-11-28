import copy
import json
import shutil
from types import SimpleNamespace
import pytest
from sqlalchemy import create_engine,inspect,text
from app import database
from app.services import practice_ai,sound
from sound_helpers import recording


@pytest.fixture
def setup_sound(client,language,monkeypatch):
    path=f"/languages/{language['id']}/practice"
    calls=[]
    def speech(chain,passage):
        calls.append(passage)
        return recording(),'test-tts'
    monkeypatch.setattr(practice_ai,'speech',speech)
    def create(mode='pronunciation',**extra):
        response=client.post(path,json={'mode':mode,'material':'I enjoy walking. We meet by the river.',**extra})
        assert response.status_code==201,response.text
        return response.json()
    return path,create,calls


def upload(client,path,session,uid='take-one',**kwargs):
    return client.post(f"{path}/{session['id']}/recordings",headers={'content-type':'audio/wav','x-take-id':uid},content=recording(),**kwargs)


def test_reference_and_sentence_audio_survive_both_transitions_and_archive(client,setup_sound):
    path,create,calls=setup_sound
    s=create('shadowing')
    sid=s['id'];segment=s['state']['sound']['segments'][0]['id']
    original=client.post(f'{path}/{sid}/audio').content
    sentence=client.post(f'{path}/{sid}/audio?segment={segment}').content
    assert len(calls)==2
    child=create(parent_id=sid)
    assert child['has_audio'] and segment in child['state']['sound_ready']
    assert client.post(f"{path}/{child['id']}/audio").content==original
    assert client.post(f"{path}/{child['id']}/audio?segment={segment}").content==sentence
    assert len(calls)==2
    row=client.get(f"{path}/{child['id']}").json()
    completed=client.post(f"{path}/{row['id']}/actions",json={'action':'archive_finish','revision':row['revision']}).json()
    archive=completed['archive_id']
    assert client.get(f'{path}/{archive}/audio?segment={segment}').content==sentence
    assert client.post(f'{path}/{archive}/audio?segment={segment}').content==sentence
    new=create('shadowing',parent_id=archive)
    assert client.get(f"{path}/{new['id']}/audio?segment={segment}").content==sentence
    assert len(calls)==2


def test_upload_is_decoded_reference_bound_and_idempotent(client,setup_sound):
    path,create,_=setup_sound;s=create()
    assert upload(client,path,s).status_code==409
    client.post(f"{path}/{s['id']}/audio")
    first=upload(client,path,s)
    assert first.status_code==200,first.text
    assert len(upload(client,path,s).json())==1
    take=first.json()[0]
    assert take['duration']==1 and take['segment']=='all' and take['reference_id']==s['state']['sound']['id']
    assert client.get(f"{path}/{s['id']}/recordings/{take['id']}").content==recording()
    invalid=client.post(f"{path}/{s['id']}/recordings",headers={'content-type':'audio/webm'},content=b'not-audio')
    assert invalid.status_code==400
    assert upload(client,path,s,params={'reference_id':'another-reference'}).status_code==409
    changed=client.post(f"{path}/{s['id']}/recordings",headers={'content-type':'audio/wav','x-take-id':'take-one'},content=recording(2))
    assert changed.status_code==409
    for n in range(2,6):assert upload(client,path,s,uid=f'take-{n}').status_code==200
    assert upload(client,path,s,uid='six').status_code==400
    assert len(upload(client,path,s).json())==5


def test_archived_recordings_are_read_only_with_metadata(client,setup_sound):
    path,create,_=setup_sound;s=create();client.post(f"{path}/{s['id']}/audio")
    assert upload(client,path,s).status_code==200
    current=client.get(f"{path}/{s['id']}").json()
    archive=client.post(f"{path}/{s['id']}/actions",json={'action':'archive_finish','revision':current['revision']}).json()['archive_id']
    takes=client.get(f'{path}/{archive}/recordings').json()
    assert takes[0]['duration']==1 and takes[0]['client_id']=='take-one'
    tid=takes[0]['id']
    assert client.delete(f'{path}/{archive}/recordings/{tid}').status_code==409
    assert client.post(f'{path}/{archive}/recordings/{tid}/evaluate').status_code==409
    assert client.delete(f'{path}/{archive}').status_code==204
    assert client.get(f'{path}/{archive}/recordings/{tid}').status_code==404


def audio_provider(chain,payload,parse,*args,**kwargs):
    encoded=json.dumps(payload['generationConfig']['responseSchema'])
    assert '$defs' not in encoded and '$ref' not in encoded
    parts=payload['contents'][0]['parts']
    assert parts[1]['inlineData']['mimeType']=='audio/wav'
    assert len(parts[1]['inlineData']['data'])>100
    value=json.loads(parts[0]['text']);context=value.get('context',value)
    result={'status':'reviewed','summary':'Bir ifadeye odaklan.','transcript':context['reference'],
            'observations':[{'quote':'I enjoy walking.','explanation':'Kısa bir durak dene.','practice':'İfadeyi yeniden söyle.'}],
            'next_step':'Örneği tekrar dinle.'}
    if 'valid' in payload['generationConfig']['responseSchema']['properties']:result['valid']=True
    return parse({'candidates':[{'content':{'parts':[{'text':json.dumps(result)}]}}]}),chain['models'][0]


def test_feedback_receives_actual_audio_is_reviewed_and_cached(client,setup_sound,monkeypatch):
    path,create,_=setup_sound;s=create();client.post(f"{path}/{s['id']}/audio");take=upload(client,path,s).json()[0]
    calls=[]
    def provider(*args,**kwargs):calls.append(args[1]);return audio_provider(*args,**kwargs)
    monkeypatch.setattr(practice_ai,'request',provider)
    endpoint=f"{path}/{s['id']}/recordings/{take['id']}/evaluate"
    response=client.post(endpoint)
    assert response.status_code==200,response.text
    assert response.json()[0]['analysis']['scope']=='audio' and len(calls)==2
    assert client.post(endpoint).status_code==200 and len(calls)==2
    assert client.post(f"{path}/{s['id']}/actions",json={'action':'evaluate','revision':1,'text':'arbitrary claimed pronunciation'}).status_code==400


def test_silence_is_not_sent_to_ai_and_invalid_feedback_is_not_stored(client,setup_sound,monkeypatch):
    path,create,_=setup_sound;s=create();client.post(f"{path}/{s['id']}/audio")
    silent=client.post(f"{path}/{s['id']}/recordings",headers={'content-type':'audio/wav','x-take-id':'silent'},content=recording(silent=True)).json()[0]
    monkeypatch.setattr(practice_ai,'request',lambda *a,**k:pytest.fail('Silent audio must not reach provider'))
    assert client.post(f"{path}/{s['id']}/recordings/{silent['id']}/evaluate").json()['detail']['code']=='recording_silent'
    take=upload(client,path,s).json()[0]
    def invalid(chain,payload,parse,*args,**kwargs):
        result={'status':'reviewed','summary':'x','transcript':'x','observations':[{'quote':'NOT IN SOURCE','explanation':'x','practice':'x'}],'next_step':'x'}
        try:return parse({'candidates':[{'content':{'parts':[{'text':json.dumps(result)}]}}]}),'test'
        except ValueError:raise practice_ai.AIUnavailable('invalid_response')
    monkeypatch.setattr(practice_ai,'request',invalid)
    assert client.post(f"{path}/{s['id']}/recordings/{take['id']}/evaluate").status_code==503
    assert not client.get(f"{path}/{s['id']}/recordings").json()[0].get('analysis')


def test_reference_lookup_uses_canonical_text(client,setup_sound,monkeypatch):
    from app.crud import reading
    path,create,_=setup_sound;s=create('shadowing')
    def explain(db,cid,data,**kwargs):
        assert data.passage=='I enjoy walking. We meet by the river.'
        assert data.passage[data.start:data.end]=='walking'
        return {'reliable':False,'term':'walking'}
    monkeypatch.setattr(reading,'explain',explain)
    body={'message_id':s['state']['sound']['id'],'selection':'walking','start':8,'end':15,'message_revision':1}
    assert client.post(f"{path}/{s['id']}/explain",json=body).status_code==200
    assert client.post(f"{path}/{s['id']}/explain",json={**body,'message_id':'wrong'}).status_code==400


def test_sound_material_generation_is_schema_bound_and_editor_reviewed(client,setup_sound,monkeypatch):
    path,create,_=setup_sound;s=create(material='',sound_focus='stress',sound_target='a train ticket')
    seen=[]
    def generate(chain,prompt,schema,**kwargs):
        seen.append(schema.__name__)
        assert kwargs['response_schema']
        assert '$defs' not in json.dumps(kwargs['response_schema'])
        if schema.__name__=='SoundMaterial':
            assert json.loads(prompt)['sound_focus']=='stress'
            return {'title':'Tickets','passage':'A ticket, please. Thank you.','questions':[],'focus_note':'Vurgulu heceyi dinle.'},'test'
        return {'valid':True,'issues':[]},'test'
    monkeypatch.setattr(practice_ai,'generate',generate)
    result=client.post(f"{path}/{s['id']}/actions",json={'action':'generate','revision':0})
    assert result.status_code==200 and len(result.json()['state']['sound']['segments'])==2
    assert seen==['SoundMaterial','SoundMaterialReview']


def test_additive_sound_migration_preserves_legacy_audio_and_runs_twice(tmp_path,monkeypatch):
    engine=create_engine(f"sqlite:///{(tmp_path/'old.db').as_posix()}")
    with engine.begin() as conn:
        conn.execute(text('CREATE TABLE practice_sessions (id INTEGER PRIMARY KEY)'))
        conn.execute(text('CREATE TABLE pronunciation_takes (id INTEGER PRIMARY KEY, session_id INTEGER, audio BLOB)'))
        conn.execute(text("INSERT INTO pronunciation_takes VALUES (1,1,X'010203')"))
    monkeypatch.setattr(database,'engine',engine)
    database.ensure_schema();database.ensure_schema()
    assert 'sound_references' in inspect(engine).get_table_names()
    with engine.connect() as conn:
        row=conn.execute(text('SELECT audio,details FROM pronunciation_takes')).one()
        assert row[0]==b'\x01\x02\x03' and row[1]=='{}'
    engine.dispose()


def test_decode_rejects_overlong_or_broken_audio_and_missing_decoder(monkeypatch):
    from app.crud.practice import PracticeError
    with pytest.raises(PracticeError):sound.decode(b'fake','audio/webm')
    with pytest.raises(PracticeError):sound.decode(recording(.1),'audio/wav')
    monkeypatch.setattr(shutil,'which',lambda _:None)
    with pytest.raises(PracticeError) as exc:sound.decode(recording(),'audio/wav')
    assert exc.value.code=='audio_decoder_unavailable'
