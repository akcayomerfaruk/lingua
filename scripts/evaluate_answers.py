"""Offline exact-match regression by default. --live --model explicitly calls AI.
Only synthetic reference data is sent. No application database is opened.
"""
import argparse
import json
import os
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
os.environ['LINGUA_DATABASE_URL'] = 'sqlite://'
from app.crud.learning_path import normal

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--live',action='store_true')
    parser.add_argument('--model')
    args=parser.parse_args()
    if args.live and not args.model:parser.error('--live requires --model')
    cases=json.loads((ROOT/'backend/tests/fixtures/answer_reference.json').read_text(encoding='utf-8'))
    failures=[]
    for case in cases:
        exact=normal(case['sentence'])==normal(case['answer'])
        if exact != case['exact']:failures.append(case['id']+': exact match')
        if args.live and not exact:
            from dotenv import load_dotenv
            load_dotenv(ROOT/'.env')
            from app.services.answer_evaluation import judge
            result,_=judge({'models':[args.model],'auto_fallback':False},case['context'],case,case['answer'])
            if result['verdict'] not in case['verdicts']:failures.append(case['id']+': '+result['verdict'])
    print(json.dumps({'cases':len(cases),'live':args.live,'failures':failures}))
    return bool(failures)
if __name__=='__main__':sys.exit(main())
