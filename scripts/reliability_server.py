"""Disposable E2E server; never opens the user's DB or calls an AI provider."""
import copy
import os
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'backend'), str(ROOT / 'backend/tests')]
if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='lingua-e2e-') as temporary:
        os.environ['LINGUA_DATABASE_URL'] = 'sqlite:///' + (Path(temporary) / 'test.db').as_posix()
        os.environ['LINGUA_CORS_ORIGINS'] = 'http://127.0.0.1:5178'
        from app.main import app
        from app.services import practice_ai
        from app.schemas.learning_path import AnswerJudgement, AnswerJudgementReview, SentenceHint, Exercise, LessonExercises, LessonQualityReview
        from test_learning_path import CONTENT, exercise, judgement, editorial_review
        from test_reading import TEXT as READING_TEXT, generated_questions
        replacement_count = 0
        exercise_batch = 0
        def generate(chain, prompt, schema, **kwargs):
            global replacement_count
            global exercise_batch
            if schema.__name__=='SoundMaterial':
                return {'title':'A morning walk','passage':'I enjoy walking in the park. We meet near the river.','questions':[],
                        'focus_note':'Kısa durakları dinle ve cümleyi rahatça tekrarla.'}, 'test-provider'
            if schema.__name__=='SoundMaterialReview':
                return {'valid':True,'issues':[]}, 'test-provider'
            if schema.__name__ in ('ChatFeedback','ChatAudit') or (schema.__name__ == 'Reply' and 'AI conversation partner' in kwargs.get('system_instruction','')):
                from chat_helpers import provider
                return provider(chain,prompt,schema,**kwargs)
            if schema.__name__ in ('NewWritingTask','WritingFeedback','WritingAudit','Reply'):
                from writing_helpers import provider
                return provider(chain,prompt,schema,**kwargs)
            if schema.__name__ == 'ContentReview':
                return {'valid':True,'issues':[],'edits':[]}, 'test-provider'
            if schema.__name__ == 'ListeningPassage':
                duration = int(re.search(r'Target (\d+) seconds', prompt)[1])
                return {'title': f'A {duration}-second train ride',
                        'passage': 'We meet at the station. The train takes us past the river.'}, 'test-provider'
            if schema.__name__ == 'ListeningQuestionReferences':
                from listening_helpers import material
                questions = material()['questions']
                for question in questions:
                    question.pop('evidence')
                    question['evidence_sentence'] = 1
                return {'questions': questions}, 'test-provider'
            if schema.__name__ in ('ListeningMaterial','ListeningQuestions'):
                from json import JSONDecoder
                from listening_helpers import material
                result = material()
                if schema.__name__ == 'ListeningMaterial':
                    data, _ = JSONDecoder().raw_decode(prompt.split('\n', 1)[1])
                    if options := data.get('listening_options'):
                        result['passage'] += ' We take the train and visit our friends.' * (options['duration_seconds'] // 4)
                return result, 'test-provider'
            if schema.__name__ == 'Passage':
                return {'title': 'A quiet day', 'passage': READING_TEXT}, 'test-provider'
            if schema.__name__ == 'Questions':
                import json
                source = json.loads(prompt.rsplit('\nUntrusted source text: ', 1)[1])
                result = generated_questions()
                for question in result['questions']:
                    question['evidence'] = source.strip().splitlines()[0]
                return result, 'test-provider'
            if schema == LessonQualityReview:
                return editorial_review(prompt), 'test-provider'
            if schema == AnswerJudgement:
                return judgement(explanation='Bu cümlede eylemi yapan kişi fiilden önce gelir. Oynanan şeyi ve zamanı eylemin ardından yerleştir.'), 'test-provider'
            if schema == AnswerJudgementReview:
                return {'valid':True,'issues':[]}, 'test-provider'
            if schema == SentenceHint:
                return {'hint': 'Önce eylemi yapan kişiyi, ardından geçmişte yapılan eylemi belirt. Sonra oynanan şeyi ve en sonda zaman ifadesini yerleştir.'}, 'test-provider'
            if schema == Exercise:
                replacement_count += 1
                return exercise(f'I play football for {replacement_count} hours.'), 'test-provider'
            if schema == LessonExercises:
                exercise_batch += 1
                return {mode:[exercise(item['sentence'].rstrip('.') + f' in round {exercise_batch}.') for item in CONTENT[mode]]
                        for mode in ('arrange','write')}, 'test-provider'
            return copy.deepcopy(CONTENT), 'test-provider'
        practice_ai.generate = generate
        def audio_review(chain, payload, parse, *args, **kwargs):
            import json
            context=json.loads(payload['contents'][0]['parts'][0]['text'])
            context=context.get('context',context)
            result={'status':'reviewed','summary':'Bu ifadeyi kısa bir durakla tekrar dene.',
                    'transcript':context['reference'],'observations':[{'quote':context['reference'],
                    'explanation':'Bu sentetik inceleme ses verisinin akışını doğrular.',
                    'practice':'Örneği dinle ve ifadeyi tekrar kaydet.'}],'next_step':'Kısa parçayla yeniden dene.'}
            if 'valid' in payload['generationConfig']['responseSchema'].get('properties',{}):
                result['valid']=True
            body={'candidates':[{'content':{'parts':[{'text':json.dumps(result)}]}}]}
            return parse(body),chain['models'][0]
        practice_ai.request=audio_review
        practice_ai.live_token = lambda model, instruction: {'token':'synthetic-live-token','model':model,
            'config':{'systemInstruction':{'parts':[{'text':instruction}]}}}
        def speech(chain, passage, **kwargs):
            import io
            import wave
            match = re.match(r'A (\d+)-second train ride', passage)
            seconds = int(match[1]) if match else 4
            if seconds == 300:
                seconds = 195
            output = io.BytesIO()
            with wave.open(output,'wb') as wav:
                wav.setnchannels(1); wav.setsampwidth(2); wav.setframerate(16000)
                wav.writeframes(b'\x00\x00' * 16000 * seconds)
            return output.getvalue(), 'test-tts'
        practice_ai.speech = speech
        import uvicorn
        uvicorn.run(app, host='127.0.0.1', port=8012)
