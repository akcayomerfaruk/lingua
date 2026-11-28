import json


def task():
    return {'title':'My favorite free time activity','prompt':'Sevdiğin bir boş zaman etkinliğini anlat.',
        'audience':'Bir arkadaşın','purpose':'Sevdiğin etkinliği paylaşmak',
        'guiding_questions':['Nerede yapıyorsun?','Neden seviyorsun?'],
        'requirements':['Sevdiğin etkinliği belirt.','Nerede yaptığını açıkla.','10–80 kelime yaz.'],
        'min_words':10,'max_words':80,'length_requirement':'10–80 kelime yaz.'}


def provider(chain, prompt, schema, **kwargs):
    if schema.__name__ == 'NewWritingTask':
        return task(), 'test-writing'
    if schema.__name__ == 'ContentReview':
        return {'valid':True,'issues':[],'edits':[]}, 'test-writing'
    if schema.__name__ == 'Reply':
        return {'reply':'Etkinliği nerede yaptığını bir cümleyle ekle.','correction':''}, 'test-writing'
    packet=json.loads(prompt.rsplit('\n',1)[-1])
    text=packet['student_text']
    requirements=(packet.get('assignment') or {}).get('requirements',[])
    assessments=[]
    for row in requirements:
        quote='reading books' if row=='Sevdiğin etkinliği belirt.' and 'reading books' in text else 'in my bedroom' if row=='Nerede yaptığını açıkla.' and 'in my bedroom' in text else ''
        assessments.append({'requirement':row,'status':'met' if quote else 'missing','evidence':quote,
                            'explanation':'Metindeki ifade bu maddeyi karşılıyor.' if quote else 'Bu ayrıntıyı ekleyebilirsin.'})
    return {'summary':'Yazını küçük adımlarla geliştirebilirsin.', 'strengths':['Tercihini anlaşılır biçimde ifade etmişsin.'],
        'improvements':['Etkinliği nerede yaptığını belirt.'], 'revision':'',
        'requirements':assessments,
        'corrections':[{'quote':'i like','suggestion':'I like','explanation':'İngilizcede I zamiri büyük yazılır.','kind':'error'}] if 'i like' in text else [],
        'valid':True,'revision_faithful':'preserved'}, 'test-writing'
