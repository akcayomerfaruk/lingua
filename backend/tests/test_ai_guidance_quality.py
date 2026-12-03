import pytest

from app.services import practice_ai
from app.services.answer_evaluation import hint_reveals_answer, sentence_hint


@pytest.mark.parametrize('sentence', [
    'I have two books.',
    'Could you send me the address?',
    'Although it was raining, we went out.',
    'I have a bath every evening.',
])
def test_first_hint_always_uses_provider_for_the_specific_sentence(monkeypatch, sentence):
    import json
    from app.schemas.learning_path import SentenceHint

    item = {'sentence': sentence, 'translation': 'Türkçe kaynak'}
    context = {'target': 'English', 'native': 'Turkish'}
    calls = []
    def generate(chain, prompt, schema, **kwargs):
        calls.append(json.loads(prompt))
        assert schema is SentenceHint
        assert 'ACTUAL target-language clause structure' in kwargs['system_instruction']
        return {'hint': 'Cümlenin öğelerinin görevlerini düşün.'}, 'selected'
    monkeypatch.setattr(practice_ai, 'generate', generate)
    result, model = sentence_hint({}, context, item)
    assert model == 'selected' and calls == [{'context':context, **item}]
    assert not hint_reveals_answer(result['hint'], item)


@pytest.mark.parametrize('hint', [
    'We need to visit the bank.',
    "Özne 'We', ardından 'need to visit' ve nesne 'the bank'.",
])
def test_answer_leaking_model_hint_is_rejected(monkeypatch, hint):
    monkeypatch.setattr(practice_ai, 'generate', lambda *args, **kwargs: ({'hint': hint}, 'test'))
    with pytest.raises(practice_ai.AIUnavailable):
        sentence_hint({}, {'target': 'English', 'native': 'Turkish'}, {'sentence': 'We need to visit the bank.', 'translation': 'Bankaya gitmemiz gerekiyor.'})


def test_role_only_model_hint_is_retained(monkeypatch):
    hint = 'Önce özneyi, ardından gereklilik bildiren fiil grubunu ve nesneyi yerleştir.'
    monkeypatch.setattr(practice_ai, 'generate', lambda *args, **kwargs: ({'hint': hint}, 'test'))
    assert sentence_hint({}, {'target': 'English', 'native': 'Turkish'}, {'sentence': 'We need to visit the bank.', 'translation': 'Bankaya gitmemiz gerekiyor.'})[0]['hint'] == hint
