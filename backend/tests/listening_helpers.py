import copy


def material(title='A train journey'):
    return {'title':title, 'passage':'We meet at the station.', 'questions':[
        {'question':f'Where do we meet, question {i+1}?', 'options':['Station','Cafe'], 'answer':0,
         'explanation':'İstasyonda buluşuyoruz.', 'evidence':'at the station',
         'option_feedback':['Metinde buluşma yeri istasyon olarak belirtiliyor.','Metinde kafede buluşulduğu söylenmiyor.']}
        for i in range(4)]}


def provider(chain, prompt, schema, **kwargs):
    if schema.__name__ == 'ContentReview':
        return {'valid':True, 'issues':[], 'edits':[]}, 'gemini-test'
    return copy.deepcopy(material()), 'gemini-test'
