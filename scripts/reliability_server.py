"""Disposable E2E server; never opens the user's DB or calls an AI provider."""
import copy
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'backend'), str(ROOT / 'backend/tests')]
if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='lingua-e2e-') as temporary:
        os.environ['LINGUA_DATABASE_URL'] = 'sqlite:///' + (Path(temporary) / 'test.db').as_posix()
        os.environ['LINGUA_CORS_ORIGINS'] = 'http://127.0.0.1:5178'
        from app.main import app
        from app.services import practice_ai
        from app.schemas.learning_path import AnswerJudgement
        from test_learning_path import CONTENT
        def generate(chain, prompt, schema, **kwargs):
            if schema == AnswerJudgement:
                return {'verdict': 'try_again', 'explanation': 'Check the meaning.'}, 'test-provider'
            return copy.deepcopy(CONTENT), 'test-provider'
        practice_ai.generate = generate
        import uvicorn
        uvicorn.run(app, host='127.0.0.1', port=8012)
