"""Bounded Gemini requests. Never expose provider bodies or credentials in errors."""
import base64
import io
import json
import os
import time
import wave
from datetime import datetime, timedelta, timezone

import httpx
from pydantic import ValidationError
from app.services.ai_config import HYDROGEN_MODEL
from app.services.ai_observability import begin_call, event, rate_limit_metadata, schema_error_details


class AIUnavailable(Exception):
    def __init__(self, code='provider_unavailable', *, reason=None, fields=()):
        self.code = code
        self.reason = reason
        self.fields = fields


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
        raise AIUnavailable('invalid_response', reason='provider_rejected_request')
    response.raise_for_status()


def provider_post(model, operation, url, *, attempt=1, **kwargs):
    call_id, started = begin_call(model, operation, attempt, timeout=kwargs.get('timeout'))
    try:
        response = httpx.post(url, **kwargs)
    except httpx.HTTPError as error:
        event('AI_FAILURE', warning=True, call_id=call_id, operation=operation, model=model,
              elapsed_ms=round((time.monotonic() - started) * 1000),
              reason='timeout' if isinstance(error, httpx.TimeoutException) else 'network_error',
              transport_error=type(error).__name__)
        raise
    response.extensions['lingua_ai_call_id'] = call_id
    event('AI_RECEIVE', warning=response.status_code >= 400, call_id=call_id,
          operation=operation, model=model, http_status=response.status_code,
          elapsed_ms=round((time.monotonic() - started) * 1000),
          **(rate_limit_metadata(response) if response.status_code in (429, 503) else {}))
    return response


def request(chain, payload, parse, active=None, *, credential=None, timeout=40, retry_503=False, operation='generateContent'):
    credential = credential or key()
    model = candidates(chain)[0]
    if model == HYDROGEN_MODEL:
        config = payload.get('generationConfig', {}).copy()
        for field in ('temperature', 'topP', 'topK', 'maxOutputTokens'):
            config.pop(field, None)
        config['thinkingConfig'] = {'thinkingLevel': 'LOW'}
        payload = {**payload, 'generationConfig': config}
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
    headers = {'x-goog-api-key': credential}
    deadline = time.monotonic() + timeout
    response = None
    data = None
    try:
        response = provider_post(model, operation, url, headers=headers, json=payload, timeout=timeout)
        if retry_503 and response.status_code == 503:
            if deadline - time.monotonic() > 1:
                time.sleep(0.5)
                response = provider_post(model, operation, url, attempt=2, headers=headers, json=payload, timeout=deadline - time.monotonic())
            if response.status_code == 503:
                raise AIUnavailable('provider_busy')
        check_status(response)
        data = response.json()
        return parse(data), model
    except httpx.TimeoutException:
        raise AIUnavailable('provider_timeout' if retry_503 else 'provider_unavailable') from None
    except httpx.HTTPError:
        raise AIUnavailable('provider_unavailable') from None
    except (ValueError, KeyError, TypeError, IndexError, AttributeError) as error:
        fields = ()
        if isinstance(error, ValidationError):
            reason = 'response_schema'
            fields = schema_error_details(error)
        elif isinstance(error, json.JSONDecodeError):
            reason = 'invalid_json'
        else:
            reason = 'response_envelope'
        metadata = {}
        if isinstance(data, dict):
            choices = data.get('candidates')
            choice = choices[0] if isinstance(choices, list) and choices and isinstance(choices[0], dict) else {}
            finish = choice.get('finishReason')
            if isinstance(finish, str) and finish in ('STOP', 'MAX_TOKENS', 'SAFETY', 'RECITATION', 'OTHER',
                                                       'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'):
                metadata['finish_reason'] = finish
            feedback = data.get('promptFeedback')
            blocked = feedback.get('blockReason') if isinstance(feedback, dict) else None
            if isinstance(blocked, str) and blocked in ('SAFETY', 'OTHER', 'BLOCKLIST', 'PROHIBITED_CONTENT'):
                metadata['block_reason'] = blocked
            usage = data.get('usageMetadata')
            if isinstance(usage, dict):
                for source, target in (('promptTokenCount', 'input_tokens'), ('candidatesTokenCount', 'output_tokens'),
                                       ('thoughtsTokenCount', 'thinking_tokens')):
                    count = usage.get(source)
                    if type(count) is int and 0 <= count <= 10_000_000:
                        metadata[target] = count
        event('AI_INVALID_RESPONSE', warning=True, model=model, operation=operation, reason=reason,
              fields=','.join(fields) or '-',
              call_id=response.extensions.get('lingua_ai_call_id', '-') if response is not None else '-', **metadata)
        raise AIUnavailable('invalid_response', reason=reason, fields=fields) from None

def generate(chain, prompt, schema, active=None, *, response_schema=None, system_instruction=None, timeout=40, temperature=None):
    def parse(data):
        text = ''.join(p.get('text', '') for p in data['candidates'][0]['content']['parts'])
        return schema.model_validate(json.loads(text)).model_dump()
    generation_config = {'responseMimeType': 'application/json', 'maxOutputTokens': 6000}
    if temperature is not None:
        generation_config['temperature'] = temperature
    if response_schema is not None:
        generation_config['responseSchema'] = response_schema
    payload = {
        'contents': [{'role': 'user', 'parts': [{'text': prompt}]}],
        'generationConfig': generation_config,
    }
    if system_instruction:
        payload['systemInstruction'] = {'parts': [{'text': system_instruction}]}
    return request(chain, payload, parse, active, timeout=timeout, operation=schema.__name__)


def speech(chain, passage, *, timeout=40):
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
    }, parse, timeout=timeout, operation='speech')


def live_token(model, instruction):
    now = datetime.now(timezone.utc)
    config = {'responseModalities': ['AUDIO'], 'systemInstruction': {'parts': [{'text': instruction}]},
              'inputAudioTranscription': {}, 'outputAudioTranscription': {},
              'sessionResumption': {}, 'contextWindowCompression': {'slidingWindow': {}}}
    try:
        response = provider_post(model, 'live_token', 'https://generativelanguage.googleapis.com/v1beta/auth_tokens',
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
