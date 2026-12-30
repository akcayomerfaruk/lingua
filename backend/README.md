# Vocafolio Backend

The REST API for Vocafolio, built with Java 21, Spring Boot 4 and PostgreSQL 18. See the
[main README](../README.md) for an overview and installation.

## Running

You need Java 21 and Docker. In `backend/`:

```powershell
docker compose up -d --wait
.\mvnw.cmd spring-boot:run
```

The API runs at `http://127.0.0.1:8020`. Its health check is at `/actuator/health`.

## Configuration

Settings are read from environment variables or from the `.env` file in the repository root.
Environment variables take precedence.

| Variable | Default | Description |
|---|---|---|
| `GEMINI_API_KEY` | empty | Required for the AI features |
| `AI_TEXT_MODEL` | first model in the list | Text model used when none is selected in Settings |
| `VOCAFOLIO_AI_DAILY_LIMIT` | `300` | AI calls per user per day; the automatic check of written lessons is not counted |
| `VOCAFOLIO_DB_URL` | `jdbc:postgresql://localhost:5432/vocafolio` | Database URL |
| `VOCAFOLIO_DB_USER` | `vocafolio` | Database user |
| `VOCAFOLIO_DB_PASSWORD` | `vocafolio` | Database password, for local development only |

The model lists are in `src/main/resources/application.yaml`.

## Structure

The code is organized by feature under `com.vocafolio`:

| Package | Responsibility |
|---|---|
| `account` | Registration, sign-in and sessions |
| `notebook` | Notebooks and languages |
| `entry` | Words, topics, labels, import and the daily agenda |
| `lesson` | Word and topic lessons |
| `study`, `stats` | Study records and statistics |
| `suggestion` | Word and topic suggestions |
| `reading`, `listening` | Reading and listening |
| `practice` | Writing, chat, speaking, shadowing and pronunciation |
| `ai` | Gemini client, model selection and daily limit |
| `common` | Error format and shared utilities |

- **Sessions:** Stored on the server; the browser holds an HttpOnly cookie. Write requests need a CSRF header.
- **Ownership:** Requests under `/api/notebooks/{id}` are answered only for the owner of the notebook.
- **Schema:** Managed by Flyway. To change it, add a new file to `src/main/resources/db/migration`;
  never edit a migration that has already been applied.

## Tests

```powershell
.\mvnw.cmd verify
```

Testcontainers starts a temporary PostgreSQL instance, so Docker must be running. The tests never call
the real AI service.

## Backups

`start-vocafolio.bat` makes a new automatic backup if the last one is more than 24 hours old, and keeps the
last five in `backups/`. Manual backups are never deleted automatically. In the repository root:

```powershell
# Create a backup
powershell -ExecutionPolicy Bypass -File scripts\backup-vocafolio.ps1

# Restore a backup (close the Vocafolio Backend window first)
powershell -ExecutionPolicy Bypass -File scripts\restore-vocafolio.ps1 -File backups\FILE.dump
```

Restoring replaces the whole database, so the script asks you to type `EVET` (Turkish for "yes"). It first
backs up the current state and loads the chosen file into a separate database. If that fails, the current
data stays in place.

Backups are not committed to Git, but they are on the same disk. Copy them somewhere else from time to
time to protect against disk failure.
