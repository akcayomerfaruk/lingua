# Vocafolio

[![Backend](https://github.com/akcayomerfaruk/vocafolio/actions/workflows/backend.yml/badge.svg)](https://github.com/akcayomerfaruk/vocafolio/actions/workflows/backend.yml)
[![Frontend](https://github.com/akcayomerfaruk/vocafolio/actions/workflows/frontend.yml/badge.svg)](https://github.com/akcayomerfaruk/vocafolio/actions/workflows/frontend.yml)

A web app for language learners that runs on your own computer. It brings together personal word and
topic notebooks, spaced repetition and AI-assisted practice. There is no fixed curriculum: you decide
what to study, and Vocafolio keeps your notes and review schedule.

| Today | Words |
| :---: | :---: |
| ![Today](docs/screenshots/01-today.png) | ![Words](docs/screenshots/02-words.png) |

| Lesson | Practice |
| :---: | :---: |
| ![Lesson](docs/screenshots/03-lesson.png) | ![Practice](docs/screenshots/04-practice.png) |

| Chat | Journal |
| :---: | :---: |
| ![Chat](docs/screenshots/05-chat.png) | ![Journal](docs/screenshots/06-journal.png) |

The pictures show example data.

## Features

- **Notebooks:** A target language, a native language and up to three helper languages. Each notebook has its own content and progress.
- **Words and topics:** Meanings in several languages, pronunciation, labels, search, filters, and CSV import and export.
- **Lessons:** Recognition, word ordering and sentence writing. A lesson stopped by the daily AI limit continues where you left off.
- **Spaced repetition:** Learned items come back at intervals of 1, 3, 7, 14 and 30 days.
- **AI-assisted practice:** Reading, listening, writing, chat, live speaking, shadowing and pronunciation. Writing, chat and speaking are saved as you go, so you can continue them later.
- **Statistics:** 7, 30 and 90-day views, a study calendar and daily details.
- **Accounts:** Users see only their own notebooks.

Languages you can study, also available for the interface: Turkish, English, Italian, Spanish, German and French.

## Tech stack

| Layer | Technologies |
|---|---|
| Backend | Java 21, Spring Boot 4, Spring Security, Spring Data JPA, Flyway |
| Database | PostgreSQL 18 (Docker) |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query |
| AI | Google Gemini |
| Testing | JUnit, Testcontainers, Playwright |

## Installation

The start and backup scripts are for Windows. You need:

- Java 21
- Node.js 22.12 or later
- Docker Desktop

```powershell
git clone https://github.com/akcayomerfaruk/vocafolio.git
cd vocafolio
npm.cmd --prefix frontend ci
Copy-Item .env.example .env
```

To use the AI features, add a [Google AI Studio](https://aistudio.google.com/apikey) key to
`GEMINI_API_KEY` in `.env`. Notebooks, words and topics work without a key.

## Running the app

```powershell
.\start-vocafolio.bat
```

The script starts the database, the backend and the frontend, then opens <http://127.0.0.1:5173> in
your browser. Create an account the first time you open it. To stop the app, close the two windows
the script opened.

It serves the built interface, which is the fastest. To work on the interface, use
`.\start-vocafolio-dev.bat` instead: it runs the development server, where changes appear as you save.

## Project structure

```text
backend/    Spring Boot application and database schema
frontend/   React interface and browser tests
scripts/    Start, backup and restore scripts
method/     Research notes from the design phase (in Turkish)
```

Development details: [backend/README.md](backend/README.md) ·
[frontend/README.md](frontend/README.md)

## Tests

```powershell
# in backend/
.\mvnw.cmd verify

# in frontend/
npm.cmd run format:check
npm.cmd run lint
npm.cmd run build
npm.cmd run test:e2e
```

The backend and browser tests need Docker. They use a temporary database and fake AI responses, so
they do not touch your data or your Gemini quota.

## Data and privacy

- Your data is stored in PostgreSQL on your computer. The start script makes at most one automatic backup a day
  and keeps the last five in `backups/`. See [Backups](backend/README.md#backups).
- The AI features send the relevant text and audio to Google Gemini.
- Only the backend reads the API key. For live speaking, the browser receives a single-use token.

> [!WARNING]
> `docker compose down -v` permanently deletes the database.

## Limitations

- The app is configured for local use only and is not ready to be deployed on the internet.
- The start and backup scripts work on Windows only.
- Lessons, word suggestions and practice need a Gemini key and an internet connection. Gemini has its own usage limits.
- Six languages can be studied: Turkish, English, Italian, Spanish, German and French.

## License

Released under the [MIT License](LICENSE).
