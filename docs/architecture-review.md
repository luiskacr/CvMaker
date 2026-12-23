# Architecture review (December 2026)

A technical-lead review done before opening the code. It records what was found, what changed, and what is still recommended.

## Summary

The product logic was solid: clear principles, evidence checks on every AI answer, safe local-only defaults, atomic writes and a sensible file layout. The problems were in how the code was organized and written, not in what it did:

- One 460-line route file handled every endpoint with nested `if` chains, plus a hidden "override" mechanism to reuse CV endpoints for jobs and library documents.
- Code was written as dense one-liners (lines of 300–600 characters), with Spanish comments and identifiers mixed with English.
- No layering: the UI imported server modules (one of them pulled the `docx` package into the browser bundle), and file-layout knowledge was duplicated in six modules.
- AI prompts were string constants inside the code.
- Tests covered some pure functions and PDF output, but no user flow through the API.

## Findings and changes

| # | Finding | Severity | Change |
|---|---|---|---|
| 1 | God route: `app/api/[...path]/route.ts` with every endpoint and an `Override` hack | High | Declarative `Router` and route modules (`server/http/routes/`). A `DocumentScope` interface lets the general CV, job CVs and library documents share endpoints explicitly. |
| 2 | No layers; UI imported server code | High | `core/` (pure, shared), `server/` (Node), `ui/`, `app/`. Dependencies point down only. |
| 3 | Duplicated file access (job folders listed in six places) | Medium | Repositories: `server/storage/people.ts`, `jobs.ts`. |
| 4 | Provider-specific `if/else` for seven AI programs | Medium | Strategy pattern: one `AiProvider` interface, CLI and HTTP strategies, a registry. |
| 5 | AI task handling spread across ~100 lines of conditionals | Medium | `TASK_HANDLERS`: preconditions, extra context and post-processing per task. One pipeline for direct, agent and chat modes. |
| 6 | Prompts hard-coded in Spanish inside the code | Medium | `prompts/*.md` with includes and placeholders, local overrides in the data folder, tests for missing files and unknown placeholders. Translated to English, with the answer language set explicitly. |
| 7 | Dense, unreadable code; mixed languages | Medium | Prettier (110 columns), descriptive names, English code, comments and docs. UI text moved to locale files (see below). |
| 8 | No flow tests | High | 73 flow tests through the real API handler with temporary data, covering every user flow except the AI model. 54 unit tests. |
| 9 | Job fetcher followed redirects before checking them (a public URL could redirect to a local address) and pretended to be Chrome | Medium (security) | Redirects followed by hand and validated per hop; honest user agent. |
| 10 | Desktop build produced two CPU architectures and left unpacked `.app` copies, which macOS registered as extra installations | Low (user-facing) | One architecture by default, unpacked apps removed and unregistered, `npm run desktop:install`. |
| 11 | Hidden coupling: the interview check filtered warnings with `w.includes('Cifras')` | Low | `unsupportedNumbers()` returns data; messages are built from it. |
| 12 | Hacky API calls from the UI (`api('/../data/backups')`) | Low | `apiRoot()` for non-person endpoints. |
| 13 | Server-generated texts only in Spanish (calendar titles, version messages, monitor notes) | Low | Generated in the person's interface language. |
| 15 | Texts hard-coded as `t('Spanish', 'English')` pairs (about 1,250 calls); only two languages possible | Medium | Locale files per language (`src/locales/*.json`, about 1,190 typed keys). Adding a language is adding a file. Core logic returns message keys; the server answers in the request language. |
| 16 | Country list and job sites hard-coded, with research dates shown in the UI | Medium | `markets/*.json` catalog plus markets and sites the person adds from the app; no dates or "unverified" labels in the UI; currency is any ISO code. |
| 14 | Dead code (unused scheduler registration API, unused imports) | Low | Removed. |

The on-disk data format did not change, so existing data folders keep working. The MCP tools have English names (`propose_job`, `proposal_status`); the old Spanish names still work as aliases.

## Still recommended

In rough priority order:

1. ~~**Choose a license**~~ Done: AGPL-3.0 (`LICENSE`).
2. **CI.** `.github/workflows/ci.yml` runs typecheck, format check and tests on every push. Keep it required for merges.
3. **Split the largest UI pages.** `Track.tsx` (1,000 lines), `JobPage.tsx`, `AnalysisPage.tsx`, `Editor.tsx` and `InterviewTab.tsx` mix data loading, state and markup. Extract data hooks (`useJob`, `useApplication`) and smaller presentational components.
4. **Browser tests for the UI.** The API flows are covered; a few Playwright end-to-end tests (create a person, add a job, log an application) would protect the pages themselves.
5. **ESLint** with React hooks rules, to catch dependency mistakes in effects.
6. **Schema versions and migrations.** Add a `version` to stored files so future format changes can be migrated instead of breaking old data.
7. **DNS check in the job fetcher.** Host names are checked as text; a public name that resolves to a private address is not caught. Resolve and check the IP before connecting.
8. **Concurrent writes.** Two tabs saving the same file: the last write wins. Acceptable for a single-person app, but worth an `updated` check if multi-window editing becomes common.
9. ~~Localized server errors~~ Done: errors carry a translation key and are answered in the request's language.
10. **Sign the desktop app** and add automatic updates before a wider release.
