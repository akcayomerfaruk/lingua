# Vocafolio Frontend

The user interface for Vocafolio, built with React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query,
React Router and i18next. See the [main README](../README.md) for an overview and installation.

## Running

Start the [backend](../backend/README.md#running) first. Then, in `frontend/`:

```powershell
npm.cmd ci
npm.cmd run dev
```

The interface runs at `http://127.0.0.1:5173`. Vite forwards `/api` requests to `http://127.0.0.1:8020`.
To use a different backend, set the `VOCAFOLIO_SERVER_URL` environment variable.

## Commands

| Command                | Purpose                         |
| ---------------------- | ------------------------------- |
| `npm.cmd run dev`      | Development server              |
| `npm.cmd run build`    | Type check and production build |
| `npm.cmd run lint`     | ESLint                          |
| `npm.cmd run format`   | Format the code with Prettier   |
| `npm.cmd run test:e2e` | Browser tests                   |

## Structure

```text
src/App.tsx       Routes
src/pages/        Pages
src/components/   Shared components and practice screens
src/hooks/        Data and behavior hooks
src/api/          Backend requests and data mapping
src/lib/          Audio, navigation and formatting helpers
src/i18n/         Interface texts (tr, en, it, es, de, fr)
e2e/              Playwright tests
```

When you add or change an interface text, update all six language files. The keys must be the same in
every file.

## Browser tests

The tests run in Microsoft Edge and need Java 21 and Docker. Playwright starts the backend on port 8022, with
a temporary database and fake AI, and the interface on port 5179. A running copy of Vocafolio is not affected.

```powershell
# One file
npm.cmd run test:e2e -- library

# One test by name
npm.cmd run test:e2e -- -g "words: edit"
```

The automated tests do not cover a real microphone or real Gemini responses.
