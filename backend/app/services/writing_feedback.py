"""Check evidence and derive task status without trusting a generated summary."""
import re

from pydantic import ValidationError

from app.schemas.practice import WritingFeedback
from app.services.practice_ai import AIUnavailable


def checked_feedback(result, text, assignment, target, *, reviewed=False):
    try:
        result = WritingFeedback.model_validate(result).model_dump()
    except ValidationError:
        raise AIUnavailable('invalid_response') from None
    rows = result['requirements']
    if assignment:
        expected = assignment.get('requirements', [])
        if not rows or (expected and sorted(r['requirement'] for r in rows) != sorted(expected)):
            raise AIUnavailable('invalid_response')
        if len({r['requirement'] for r in rows}) != len(rows):
            raise AIUnavailable('invalid_response')
        for row in rows:
            bounds = length_bounds(assignment, row['requirement'])
            if bounds:
                count = len(text.split())
                row.update(status='met' if bounds[0] <= count <= bounds[1] else 'missing', evidence='', explanation='',
                           measurement={'count':count, 'min':bounds[0], 'max':bounds[1]})
                continue
            quote = row['evidence'].strip()
            if (row['status'] == 'met' and not quote) or (quote and quote not in text):
                raise AIUnavailable('invalid_response')
        if target == 'English' and not reviewed:
            for row in rows:
                asks_question = re.search(r'\b(ask|asking|inquire|request)\b', row['requirement'], re.I)
                explicit_request = '?' in row['evidence'] or re.match(r'^(is|are|do|does|can|could|would|will|what|when|where|how)\b', row['evidence'], re.I) or re.search(r'\b(please|could|would|can)\b.*\b(tell|let|send|confirm|provide)\b', row['evidence'], re.I)
                if row['status'] == 'met' and asks_question and not explicit_request:
                    row['status'] = 'uncertain'
                    row['verification_uncertain'] = True
                    row['explanation'] = ''
        result['task_status'] = ('incomplete' if any(r['status'] == 'missing' for r in rows)
                                 else 'uncertain' if any(r['status'] == 'uncertain' for r in rows) else 'complete')
        # The UI renders the derived status instead of the provider's free-form summary.
        if not reviewed:
            result['summary'] = ''
        if result['task_status'] != 'complete' and not reviewed:
            # Free-form praise can contradict the item-level findings too.
            result['strengths'] = []
    else:
        result['requirements'] = []
    for correction in result['corrections']:
        if not correction['quote'].strip() or correction['quote'] not in text:
            raise AIUnavailable('invalid_response')
    result['word_count'] = len(text.split())
    result['editorially_reviewed'] = reviewed
    result['revision_needs_review'] = not reviewed and revision_needs_review(result['revision'], text, target)
    if not reviewed and target == 'English' and invented_english_name(result['revision'], text):
        result['revision'] = ''
    return result


def length_bounds(assignment, requirement):
    if requirement == assignment.get('length_requirement'):
        lower, upper = assignment.get('min_words'), assignment.get('max_words')
        if isinstance(lower,int) and isinstance(upper,int) and 0 <= lower <= upper:
            return lower, upper
    # Old tasks have no typed length metadata. Only recognize explicit word ranges.
    if re.search(r'\b(words?|kelime|parole|mots?|palabras?|wörter|woerter)\b',requirement,re.I):
        bounds = re.findall(r'\b\d{1,4}\b',requirement)
        if len(bounds) == 2 and int(bounds[0]) <= int(bounds[1]):
            return int(bounds[0]), int(bounds[1])


def invented_english_name(revision, source):
    source_words = set(re.findall(r"\w+", source.casefold()))
    greetings = {'Dear', 'Sir', 'Madam', 'Mr', 'Mrs', 'Ms', 'Best', 'Kind', 'Regards', 'Sincerely', 'Could', 'Can', 'Would', 'Will', 'May', 'I', 'We', 'You', 'It', 'This', 'That'}
    for match in re.finditer(r'\b[A-Z][a-z]+\b', revision):
        word = match.group()
        preceding = revision[:match.start()].rstrip(' \t')
        sentence_start = not preceding or preceding[-1] in '.!?\n'
        if not sentence_start and word not in greetings and word.casefold() not in source_words:
            return True
    return False


def revision_needs_review(revision, source, target):
    """Conservative review signal, not a factual-accuracy or named-entity check."""
    if not revision:
        return False
    source_numbers = set(re.findall(r"\d+(?:[.,]\d+)*", source))
    if set(re.findall(r"\d+(?:[.,]\d+)*", revision)) - source_numbers:
        return True
    if target != 'English':
        return False
    source_words = set(re.findall(r"\w+", source.casefold()))
    # Include sentence starts. Ordinary new capitalized words may also be flagged;
    # this is why we warn without discarding a potentially useful revision.
    return any(word.casefold() not in source_words
               for word in re.findall(r"\b[A-Z][a-z]+\b", revision))
