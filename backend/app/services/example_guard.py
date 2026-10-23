"""Target word inflections only; no vocabulary or grammar prohibitions."""
import re

IRREGULAR = {'go': {'went', 'gone'}, 'be': {'am', 'is', 'are', 'was', 'were', 'been', 'being'},
             'have': {'has', 'had'}, 'do': {'does', 'did', 'done'}, 'eat': {'ate', 'eaten'},
             'run': {'ran', 'running'}, 'swim': {'swam', 'swum', 'swimming'}, 'write': {'wrote', 'written'},
             'read': {'read'}, 'take': {'took', 'taken'}, 'see': {'saw', 'seen'}, 'make': {'made'},
             'buy': {'bought'}, 'think': {'thought'}, 'say': {'said'}, 'come': {'came'}}


def target_forms(term):
    tokens = set(re.findall(r'[a-z]+', term.lower()))
    result = set(tokens)
    for token in tokens:
        result.update(token + suffix for suffix in ('s', 'es', 'ed', 'ing'))
        if token.endswith('e'):
            result.update((token + 'd', token[:-1] + 'ing'))
        if token.endswith('y') and len(token) > 1 and token[-2] not in 'aeiou':
            result.update((token[:-1] + 'ies', token[:-1] + 'ied'))
        result.update(IRREGULAR.get(token, set()))
    return result


