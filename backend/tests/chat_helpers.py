import json


def provider(chain, prompt, schema, **kwargs):
    packet = json.loads(prompt.rsplit('\n', 1)[-1])
    if schema.__name__ == 'Reply':
        text = packet['student_message']
        return {'reply': 'That sounds interesting! What do you enjoy about it?', 'correction': '',
            'notes': [{'kind': 'minor', 'quote': 'i like', 'explanation': 'İngilizcede I zamiri büyük yazılır.', 'suggestion': 'I like'}] if 'i like' in text else []}, 'test-chat'
    user = next(m for m in packet['conversation'] if m['role'] == 'user')
    return {'title': 'A conversation about daily life', 'summary': 'Düşünceni anlaşılır biçimde paylaşmışsın.',
        'strengths': ['Tercihini ifade etmişsin.'], 'improvements': ['Yanıtına bir neden ekleyebilirsin.'],
        'revision': '', 'evidence': [{'message_id': user['id'], 'quote': user['text'][:300],
            'explanation': 'Bu ifade konuşmanın konusunu açıyor.', 'suggestion': '', 'kind': 'strength'}],
        'next_step': 'Bir sonraki mesajında neden sevdiğini açıkla.', 'valid': True}, 'test-chat'
