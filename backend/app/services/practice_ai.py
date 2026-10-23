"""Bounded Gemini requests. Never expose provider bodies or credentials in errors."""
import base64
import io
import json
import os
import time
import wave
from datetime import datetime, timedelta, timezone

import httpx


class AIUnavailable(Exception):
    def __init__(self, code='provider_unavailable'):
        self.code = code


def key():
    value = os.getenv('GEMINI_API_KEY', '').strip()
    if not value:
        raise AIUnavailable('missing_key')
    return value


def candidates(chain, active=None):
    # Even legacy callers cannot enable failover or override the saved selection.
    return chain['models'][:1]


def check_status(response):
    if response.status_code == 429:
        raise AIUnavailable('quota_exceeded')
    if response.status_code == 401:
        raise AIUnavailable('authentication_failed')
    if response.status_code in (403, 404):
        raise AIUnavailable('model_not_found')
    if response.status_code == 400:
        # Inspect only the structured status, never expose a provider message.
        try:
            reason = response.json().get('error', {}).get('details', [])
            if any(d.get('reason') in ('API_KEY_INVALID', 'API_KEY_EXPIRED') for d in reason if isinstance(d, dict)):
                raise AIUnavailable('authentication_failed')
        except (ValueError, AttributeError):
            pass
        raise AIUnavailable('invalid_response')
    response.raise_for_status()


def request(chain, payload, parse, active=None, *, credential=None, timeout=40):
    credential = credential or key()
    model = candidates(chain)[0]
    try:
        response = httpx.post(
            f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
            headers={'x-goog-api-key': credential}, json=payload, timeout=timeout,
        )
        check_status(response)
        return parse(response.json()), model
    except httpx.HTTPError:
        raise AIUnavailable('provider_unavailable') from None
    except (ValueError, KeyError, TypeError, IndexError, AttributeError):
        raise AIUnavailable('invalid_response') from None

def generate(chain, prompt, schema, active=None, *, response_schema=None):
    def parse(data):
        text = ''.join(p.get('text', '') for p in data['candidates'][0]['content']['parts'])
        return schema.model_validate(json.loads(text)).model_dump()
    generation_config = {'responseMimeType': 'application/json', 'maxOutputTokens': 6000}
    if response_schema is not None:
        generation_config['responseSchema'] = response_schema
    return request(chain, {
        'contents': [{'role': 'user', 'parts': [{'text': prompt}]}],
        'generationConfig': generation_config,
    }, parse, active)


def speech(chain, passage):
    def parse(data):
        part = next((p['inlineData'] for p in data['candidates'][0]['content']['parts'] if 'inlineData' in p), None)
        if part is None:
            raise ValueError('Missing audio')
        mime = part.get('mimeType', '').lower()
        audio = base64.b64decode(part['data'], validate=True)
        if not audio or len(audio) > 30_000_000:
            raise ValueError('Invalid audio')
        if 'wav' in mime:
            try:
                with wave.open(io.BytesIO(audio), 'rb') as wav:
                    if wav.getnframes() < 1 or wav.getnchannels() != 1 or wav.getsampwidth() != 2:
                        raise ValueError('Invalid WAV')
            except wave.Error as exc:
                raise ValueError('Invalid WAV') from exc
            return audio
        if ('pcm' not in mime and 'l16' not in mime) or len(audio) % 2:
            raise ValueError('Expected PCM')
        output = io.BytesIO()
        with wave.open(output, 'wb') as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(24000)
            wav.writeframes(audio)
        return output.getvalue()
    return request(chain, {
        'contents': [{'role': 'user', 'parts': [{'text': passage,
                     'speech_metadata': {'style': 'clear and natural'}}]}],
        'generationConfig': {'responseModalities': ['AUDIO'], 'speechConfig': {
            'voiceConfig': {'voice': 'Kore'}}},
    }, parse)


def live_token(model, instruction):
    now = datetime.now(timezone.utc)
    config = {'responseModalities': ['AUDIO'], 'systemInstruction': {'parts': [{'text': instruction}]},
              'inputAudioTranscription': {}, 'outputAudioTranscription': {}}
    try:
        response = httpx.post('https://generativelanguage.googleapis.com/v1beta/auth_tokens',
            headers={'x-goog-api-key': key()}, timeout=25, json={
                'uses': 1, 'expireTime': (now + timedelta(minutes=30)).isoformat(),
                'newSessionExpireTime': (now + timedelta(minutes=1)).isoformat(),
                # REST wire shape used by the official GenAI SDK's auth-token converter.
                'bidiGenerateContentSetup': {
                    'model': 'models/' + model,
                    'generationConfig': {'responseModalities': ['AUDIO']},
                    'systemInstruction': config['systemInstruction'],
                    'inputAudioTranscription': {}, 'outputAudioTranscription': {},
                },
            })
        check_status(response)
        token = response.json()['name']
        if not isinstance(token, str) or not token:
            raise ValueError('Missing token')
    except (httpx.HTTPError, ValueError, KeyError):
        raise AIUnavailable() from None
    return {'token': token, 'model': model, 'config': config}
