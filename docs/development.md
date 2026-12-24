# Development

## Setup

Requirements: Node 24 (`nvm use` reads `.nvmrc`) and Google Chrome or Microsoft Edge (PDFs are printed with the installed browser).

```bash
npm ci
npm run dev          # http://127.0.0.1:4310, data in ./data
```

Use a separate data folder while developing so you never touch real data:

```bash
CVMAKER_DATA=/tmp/cvmaker-dev npm run dev
```

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / start (the launchers use `scripts/start.mjs`) |
| `npm test` | All tests (`test/unit` and `test/flows`) |
| `npm run test:unit` / `test:flows` | One group |
| `npm run typecheck` | TypeScript |
| `npm run format` / `format:check` | Prettier |
| `npm run check` | Typecheck, format check and tests: run before every pull request |
| `npm run desktop` | Build and open the desktop app without packaging |
| `npm run desktop:install` | macOS: build and install into /Applications |
| `npm run desktop:build` | Installer for this computer's CPU in `dist-desktop/` |
| `npm run desktop:build:all` | macOS installers for Apple Silicon and Intel |
| `npm run desktop:win` | Windows installer and portable zip |

## Tests

Tests use Node's built-in runner and run the TypeScript sources directly.

- **`test/flows/`** go through the real API handler (the same function the Next.js route calls) against a temporary data folder: onboarding, job applications, the document library, the agent inbox, agent task files, export/import, career tools and security boundaries. They cover everything a person does, **except the AI model itself**: AI answers are fixed JSON passed through the "paste the answer" path, so parsing, validation, evidence checks and saving are all tested.
- **`test/unit/`** test pure rules (profile, CV paths, metrics, salary, pipelines, parsing, prompts, routing) and the PDF/DOCX exports. Export tests are skipped automatically when no Chrome or Edge is installed.

Rules:

- Never use real data from `data/` in tests. `test/helpers/api.ts` → `useTempData()` points `CVMAKER_DATA` at a temporary folder that is removed afterwards.
- Test behavior through the API when you can; it survives refactors.
- AI output is not tested for quality: it cannot be made deterministic. Test what the app does with an answer instead.

## Conventions

- **Language.** Code, comments, docs and prompts are in English. Visible text lives in locale files (see [Languages](#languages)).
- **UI.** Follow [design.md](design.md) and use the components in `src/ui/kit.tsx`.
- **One renderer.** `src/core/render.ts` generates the HTML for both the editor and the PDF. Keep it that way.
- **Errors.** Throw `UserError` (400), `NotFoundError` (404) or `AuthError` (401) from `src/server/errors.ts` with a translation key (`new UserError('errors.jobNotFound')`). The response is translated into the request language. Anything else is logged and returns 500.
- **Schemas.** Every stored file and every AI answer has a Zod schema in `src/core/schema.ts`. Field names are the on-disk format: do not rename them without a migration.
- **Formatting.** Prettier, 110 columns. Prefer small named functions over long one-liners.

## Languages

Every visible text is a key in `src/locales/<lang>.json`, grouped by namespace (usually the component or module name):

```json
{ "meta": { "name": "Español", "englishName": "Spanish", "locale": "es" },
  "jobPage": { "analyzeJob": "Analizar vacante", "theJobIsIn": "La vacante está en {language}." } }
```

- UI: `t('jobPage.theJobIsIn', { language })`. Keys are checked by TypeScript, so a typo does not compile.
- Core logic returns messages (`{ key, params }`) instead of text: data-quality issues, export checks, AI warnings. The UI translates them.
- The server translates errors into the language in the `x-cvmaker-lang` header (the app sends it), then `Accept-Language`, then English. Generated texts (calendar titles, version messages) use the person's interface language.
- CV texts (section titles, "Present", letter closing) come from the CV language's file; month names come from `Intl`.
- Add or change a key in every file at once: `node scripts/i18n-set.mjs set ns.key "Spanish" "English"` (or `remove ns.key`).
- **Add a language:** copy `en.json` to `<code>.json`, translate it (including `meta`), and register it in `LOCALES` in `src/core/i18n.ts`. It then appears in the language selectors, and AI answers are requested in it. `npm test` fails if a key or placeholder is missing.
- The desktop app's menu has its own small files in `desktop/locales/`.

## Markets

Countries and regions, with their job sites, currency, CV paper size and suggested template, are data in `markets/*.json` (see [markets/README.md](../markets/README.md)). People add their own markets and sites from Search → Where to search; those are saved in `<data folder>/markets/` and override the bundled files. The server reads both on every request (`src/server/services/markets.ts`); the UI gets them from `GET /api/markets`.

## App icon

The icon sources are SVG files in `desktop/build/icon-src/`. `node scripts/build-icon.mjs` renders them into:

- `desktop/build/CvMaker.icon`: an Icon Composer bundle (separate layers on a solid fill). macOS 26 draws it with Liquid Glass and adapts it to the light, dark, tinted and clear appearances; electron-builder also generates the `.icns` for older macOS from it. Building it needs Xcode 26 (`actool`).
- `desktop/build/icon.png`: the flat icon for Windows and Linux.
- `src/app/icon.png`: the favicon of the web version.

The same mark is drawn in the app by `src/ui/Logo.tsx`.

## Common changes

### Improve a prompt

Edit the Markdown file in `prompts/` and run `npm test`. To try it in the installed app without rebuilding, copy it to `<data folder>/prompts/` with the same path. See [prompts/README.md](../prompts/README.md).

### Add an AI task

1. Add the result schema to `src/core/schema.ts` and register it in `TASK_SCHEMAS` (`src/core/ai-tasks.ts`); add it to `JOB_TASKS` if it runs inside a job.
2. Write `prompts/tasks/<task>.md`.
3. Declare its data in `TASK_DATA` (`src/server/ai/prompt-builder.ts`).
4. Add a handler in `TASK_HANDLERS` (`src/server/ai/tasks.ts`) if it needs preconditions, extra context or post-processing.
5. Call it from the UI with `<AiTask task="..." />`.
6. Add a flow test that pastes a fixed answer and checks what the app stores and shows.

### Add an endpoint

Add it to the matching module in `src/server/http/routes/`. Routes are matched in registration order, so register specific paths before generic ones. Add a flow test.

### Add a manual topic or step

1. Add the topic or step to `MANUAL` in `src/core/manual.ts`: `href` opens a page, `show` points at an element.
2. Mark that element with `data-tour="<target>"` (`Card` takes `tour="<target>"`).
3. Add its texts to every file in `src/locales/` (namespace `manual`).
4. `test/unit/manual.test.ts` checks that every text, page and target exists.

### Add an AI provider

Add it to `PROVIDERS` in `src/core/ai-providers.ts`, then add a strategy in `src/server/ai/providers/cli.ts` or `http.ts`.

## Agents working on this repository

`AGENTS.md` (also loaded through `CLAUDE.md`) holds the rules for coding agents and for agents doing tasks in the data folder.
