"""Console-only AI diagnostics; never log prompts, bodies, credentials or URLs."""
from collections import defaultdict, deque
from contextvars import ContextVar
from datetime import datetime
import logging
import math
import re
from threading import Lock
import time
from uuid import uuid4

request_id = ContextVar('ai_request_id', default='-')
logger = logging.getLogger('uvicorn.error')
_starts = defaultdict(deque)
_lock = Lock()
_schema_fields = frozenset({
    'term', 'meaning', 'part_of_speech', 'note', 'teaching', 'overview', 'patterns',
    'form', 'explanation', 'usage_note', 'common_mistake', 'examples', 'arrange',
    'write', 'sentence', 'translation', 'collocation', 'hint', 'accepted',
    'valid', 'issues', 'native_texts', 'verdict', 'checks', 'corrected', 'retry_hint',
    'steps', 'kind', 'severity', 'original', 'replacement', 'grammar', 'focus',
})
_schema_error_types = frozenset({
    'missing', 'string_type', 'string_too_short', 'string_too_long', 'list_type',
    'too_short', 'too_long', 'dict_type', 'model_type', 'bool_type', 'literal_error',
    'int_type', 'enum', 'extra_forbidden',
})


def schema_error_details(error):
    """Report only bounded schema positions and error categories, even for unknown keys."""
    details = []
    for item in error.errors(include_input=False, include_context=False, include_url=False)[:6]:
        path = '.'.join(str(part) if (type(part) is int and 0 <= part <= 10000)
                        or (isinstance(part, str) and part in _schema_fields) else '?'
                        for part in item['loc'][:8])
        kind = item['type'] if item['type'] in _schema_error_types else 'validation_error'
        details.append(f'{path or "root"}:{kind}')
    return tuple(details)


class TimestampedFormatter(logging.Formatter):
    def __init__(self, wrapped):
        super().__init__()
        self.wrapped = wrapped or logging.Formatter('%(levelname)s: %(message)s')

    def format(self, record):
        timestamp = datetime.fromtimestamp(record.created).astimezone().isoformat(timespec='milliseconds')
        return f'{timestamp} {self.wrapped.format(record)}'


def configure_console_timestamps():
    # Preserve Uvicorn's access/default formatter, colors, handlers and log levels.
    for name in ('uvicorn', 'uvicorn.error', 'uvicorn.access'):
        for handler in logging.getLogger(name).handlers:
            if not isinstance(handler.formatter, TimestampedFormatter):
                handler.setFormatter(TimestampedFormatter(handler.formatter))


def event(name, *, warning=False, **fields):
    values = {'request_id': request_id.get(), **fields}
    # Values come from controlled metadata, not exception messages or response bodies.
    text = ' '.join(f'{key}={value}' for key, value in values.items())
    logger.log(logging.WARNING if warning else logging.INFO, '%s %s', name, text)


def begin_call(model, operation, attempt, *, timeout=None):
    now = time.monotonic()
    with _lock:
        starts = _starts[model]
        while starts and starts[0] <= now - 60:
            starts.popleft()
        starts.append(now)
        count = len(starts)
    call_id = uuid4().hex[:12]
    metadata = {'timeout_s':round(timeout, 3)} if type(timeout) in (int, float) and math.isfinite(timeout) else {}
    event('AI_SEND', call_id=call_id, operation=operation, model=model,
          attempt=attempt, local_model_requests_60s=count, **metadata)
    return call_id, now


def rate_limit_metadata(response):
    """Allowlisted provider quota identifiers and numeric delay, never free text."""
    fields = {}
    retry = response.headers.get('retry-after', '')
    if re.fullmatch(r'\d+(?:\.\d+)?', retry):
        number = float(retry)
        if math.isfinite(number):
            fields['retry_after_s'] = number
    try:
        details = response.json().get('error', {}).get('details', [])
        for detail in details if isinstance(details, list) else []:
            if not isinstance(detail, dict):
                continue
            if detail.get('@type') == 'type.googleapis.com/google.rpc.RetryInfo':
                delay = detail.get('retryDelay', '')
                if isinstance(delay, str) and re.fullmatch(r'\d+(?:\.\d+)?s', delay):
                    number = float(delay[:-1])
                    if math.isfinite(number):
                        fields['retry_after_s'] = max(fields.get('retry_after_s', 0), number)
            if detail.get('@type') == 'type.googleapis.com/google.rpc.QuotaFailure':
                violations = detail.get('violations', [])
                if not isinstance(violations, list):
                    continue
                ids = [v.get('quotaId', '') for v in violations if isinstance(v, dict)]
                safe = [value for value in ids if isinstance(value, str)
                        and re.fullmatch(r'(?:Generate|Tokens|Requests)[A-Za-z0-9_-]{1,140}', value)]
                if safe:
                    fields['quota_ids'] = ','.join(dict.fromkeys(safe))[:400]
    except (ValueError, AttributeError, TypeError):
        pass
    return fields
