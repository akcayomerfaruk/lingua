"""Validated, non-secret AI defaults shared by suggestions and practice.

Saved UI preferences override environment defaults per capability. Blank environment
values mean 'use the default', never an empty model chain.
"""
import logging
import os

from pydantic import ValidationError

from app.schemas.practice import Chain

HYDROGEN_MODEL = 'gemini-4-hydrogen'

DEFAULT_MODELS = {
    'text': ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', HYDROGEN_MODEL],
    'live': ['gemini-3.8-live'],
    'speech': ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'],
}
LEGACY_SELECTIONS = {
    'text': {
        'gemini-3.7-flash': 'gemini-3.8-flash',
        'gemini-3.5-flash': 'gemini-3.6-flash',
    },
    'live': {
        'gemini-3.1-flash-live-preview': DEFAULT_MODELS['live'][0],
        'gemini-2.5-flash-native-audio-preview-12-2025': DEFAULT_MODELS['live'][0],
    },
    'speech': {'gemini-2.5-flash-preview-tts': DEFAULT_MODELS['speech'][0]},
}
logger = logging.getLogger(__name__)


def environment_chain(kind):
    prefix = f'AI_{kind.upper()}'
    primary = os.getenv(prefix + '_MODEL', '').strip()
    backups = os.getenv(prefix + '_MODEL_FALLBACKS')
    if primary or backups is not None:
        # Explicit empty fallbacks means no backups. Missing means built-in backups.
        models = [primary or DEFAULT_MODELS[kind][0]]
        models += ([x.strip() for x in backups.split(',') if x.strip()]
                   if backups is not None else DEFAULT_MODELS[kind][1:])
    else:
        raw = os.getenv(prefix + '_MODELS', '').strip()
        if not raw and kind == 'text':
            raw = os.getenv('AI_GEMINI_MODELS', '').strip()  # Legacy compatibility.
        models = [x.strip() for x in raw.split(',') if x.strip()] if raw else DEFAULT_MODELS[kind]
    fallback = os.getenv(prefix + '_AUTO_FALLBACK', '').strip().lower()
    enabled = kind != 'live'
    if fallback in ('true', '1', 'yes'):
        enabled = True
    elif fallback in ('false', '0', 'no'):
        enabled = False
    elif fallback:
        logger.warning('Invalid %s_AUTO_FALLBACK; using default', prefix)
    try:
        return Chain(models=models, auto_fallback=enabled).model_dump()
    except ValidationError:
        logger.warning('Invalid %s_MODELS; using built-in defaults', prefix)
        return Chain(models=DEFAULT_MODELS[kind], auto_fallback=enabled).model_dump()


def resolve(saved=None):
    result = {}
    for kind in DEFAULT_MODELS:
        try:
            result[kind] = Chain.model_validate((saved or {}).get(kind)).model_dump()
        except ValidationError:
            result[kind] = environment_chain(kind)
    # Resolve old provider IDs for saved preferences and environment defaults.
    for kind, value in result.items():
        selected = value['models'][0]
        value['models'] = [LEGACY_SELECTIONS[kind].get(selected, selected)]
    return {kind: {'models': value['models'][:1], 'auto_fallback': False} for kind, value in result.items()}
