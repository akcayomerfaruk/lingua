import pytest
from pydantic import ValidationError

from app.schemas.practice import WritingTask
from app.services.practice_ai import AIUnavailable
from app.services.writing_feedback import checked_feedback


TEXT = 'Can you tell me when it opens? My sister uses a wheelchair.'
ASSIGNMENT = {'requirements': ['Ask about opening hours', 'Ask about wheelchair access']}


@pytest.mark.parametrize('requirements', [None, []])
def test_new_task_requires_explicit_obligations(requirements):
    value = {'title': 'Museum', 'prompt': 'Ask about opening hours.'}
    if requirements is not None:
        value['requirements'] = requirements
    with pytest.raises(ValidationError):
        WritingTask.model_validate(value)


def feedback():
    return {'summary': 'Both requirements are complete!', 'strengths': [], 'improvements': [],
            'revision': '', 'requirements': [
                {'requirement': ASSIGNMENT['requirements'][0], 'status': 'met', 'evidence': 'Can you tell me when it opens?', 'explanation': 'Saatleri soruyor.'},
                {'requirement': ASSIGNMENT['requirements'][1], 'status': 'missing', 'evidence': 'My sister uses a wheelchair.', 'explanation': 'Erişim hakkında soru yok.'}]}


def test_summary_cannot_override_missing_task_requirement():
    result = checked_feedback(feedback(), TEXT, ASSIGNMENT, 'English')
    assert result['task_status'] == 'incomplete'
    assert result['summary'] == ''


@pytest.mark.parametrize('change', ['invented_quote', 'empty_met_quote', 'omitted_requirement', 'duplicated_requirement'])
def test_invalid_evidence_or_requirement_coverage_is_rejected(change):
    value = feedback()
    if change == 'invented_quote': value['requirements'][0]['evidence'] = 'Is the museum accessible?'
    elif change == 'empty_met_quote': value['requirements'][0]['evidence'] = ''
    elif change == 'omitted_requirement': value['requirements'].pop()
    else: value['requirements'][1] = value['requirements'][0].copy()
    with pytest.raises(AIUnavailable):
        checked_feedback(value, TEXT, ASSIGNMENT, 'English')


def test_uncertain_requirement_never_becomes_complete():
    value = feedback()
    value['requirements'][1]['status'] = 'uncertain'
    assert checked_feedback(value, TEXT, ASSIGNMENT, 'English')['task_status'] == 'uncertain'


def test_mentioning_wheelchair_cannot_count_as_asking_about_accessibility():
    value = feedback()
    value['requirements'][1]['status'] = 'met'
    value['strengths'] = ['All questions were asked.']
    result = checked_feedback(value, TEXT, ASSIGNMENT, 'English')
    assert result['task_status'] == 'uncertain'
    assert result['requirements'][1]['verification_uncertain']
    assert result['requirements'][1]['explanation'] == ''
    assert result['strengths'] == []


def test_new_museum_name_is_not_shown_as_a_revision():
    value = feedback()
    value['revision'] = 'Dear Science Museum Team, Can you tell me when it opens?'
    result = checked_feedback(value, TEXT, ASSIGNMENT, 'English')
    assert result['revision'] == ''
    assert result['requirements']


def test_original_name_is_retained_and_unassigned_text_has_no_task_status():
    value = feedback()
    value['revision'] = 'Dear Science Museum Team, Could you help me?'
    result = checked_feedback(value, 'Dear Science Museum Team, Can you help me?', None, 'English')
    assert result['revision'] == value['revision']
    assert 'task_status' not in result
    assert result['requirements'] == []


@pytest.mark.parametrize('text', [
    'I would like information about wheelchair access.',
    'I wonder whether the museum is wheelchair accessible.',
    'Please advise me about wheelchair access.',
])
def test_indirect_requests_are_not_declared_missing_by_pattern_check(text):
    value = feedback()
    value['requirements'] = [{'requirement': 'Ask about wheelchair access', 'status': 'met',
                             'evidence': text, 'explanation': 'Valid request.'}]
    result = checked_feedback(value, text, {'requirements': ['Ask about wheelchair access']}, 'English')
    assert result['task_status'] != 'incomplete'
    if result['task_status'] == 'uncertain':
        assert result['requirements'][0]['explanation'] == ''


@pytest.mark.parametrize(('source', 'revision'), [
    ('Someone will help me.', 'Alice will help me.'),
    ('I will visit a city.', 'Paris is my destination.'),
    ('There are 2 people.', 'There are 3 people.'),
])
def test_revision_with_new_details_has_review_signal(source, revision):
    value = feedback()
    value['revision'] = revision
    result = checked_feedback(value, source, None, 'English')
    assert result['revision_needs_review']


def test_case_only_changes_do_not_trigger_revision_warning():
    value = feedback()
    value['revision'] = 'I learn English on Monday.'
    result = checked_feedback(value, 'I learn english on monday.', None, 'English')
    assert not result['revision_needs_review']
