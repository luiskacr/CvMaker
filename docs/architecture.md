# Architecture

CvMaker is a local Next.js app. The browser (or the Electron window) talks to a local API on `localhost:4310`; the API reads and writes plain files in the data folder. There is no database and no cloud.

```text
Browser / desktop window ──> /api/* (Next.js route) ──> server/http ──> server/services, server/ai
                                                                    └──> server/storage ──> data/people/<person>/
Agent in the data folder ──> reads tasks/<task>.md, writes results/<task>.json ──────────────┘
Chat apps and agents ──> MCP server (scripts/mcp.mjs) ──> /api/agent/inbox, /api/agent/tasks (token) ──> inbox/, tasks/, results/
```

## Layers

```text
src/
  core/        Pure TypeScript shared by UI and server. No Node APIs, no I/O.
  server/      Node only: files, PDFs, AI programs, HTTP.
    storage/   File store and repositories (people, jobs, companies)
    services/  Library, inbox, calendar, data export/import, company monitor, job fetcher, scheduler
    documents/ PDF, DOCX, uploads, exports
    ai/        Prompt loading and building, task runner, providers, chat
    http/      Router, security, document scopes, route modules
  ui/          React client components (pages, kit, editor)
  app/         Next.js routes: thin wrappers around ui/ and server/http
prompts/       Every AI instruction, as Markdown
markets/       Countries/regions and their job sites, as JSON
src/locales/   Interface texts, one JSON file per language
scripts/       Web launcher, desktop build, MCP server
desktop/       Electron main process
test/          unit/ and flows/
```

Dependencies only point down: `app → ui → core` and `app → server → core`. The UI imports nothing from `server/`; shared types (schemas, provider catalog, task names) live in `core/`.

## Design patterns

| Pattern | Where | Why |
|---|---|---|
| Repository | `server/storage/people.ts`, `jobs.ts` | One place knows the file layout. Before, six modules each listed job folders and parsed `job.yml` on their own. |
| Strategy | `server/ai/providers/` | Each AI program (Claude Code, Codex, Gemini, Antigravity, GitHub Copilot, Grok, Ollama, LM Studio) implements one `AiProvider` interface. Adding a provider means adding a strategy, not another `if`. |
| Strategy (task handlers) | `server/ai/tasks.ts` | Each AI task declares its preconditions, extra context and post-processing. The three run modes (direct, agent, chat) share one pipeline. |
| Table-driven prompts | `server/ai/prompt-builder.ts`, `prompts/` | Each task declares which data blocks it needs; instructions live in Markdown so they can be improved without code changes. |
| Adapter / scope | `server/http/document-scope.ts` | The general CV, a job's tailored CV and a library document expose the same interface, so edit, preview, export and AI endpoints are written once. |
| Router | `server/http/router.ts` | Declarative route table instead of nested `if (parts[2] === ...)` checks. |
| Message keys | `core/i18n.ts`, `src/locales/` | Texts are data: core and server return `{ key, params }` and each reader translates them, so adding a language needs no code. |
| Data catalog | `markets/`, `server/services/markets.ts` | Countries and job sites are data with a schema, extended by contributors or by each person without code changes. |
| Pure core | `core/` | Business rules (stages, metrics, evidence checks, rendering) are pure functions, tested without disk or network. |

## Data layout

The data folder is `CVMAKER_DATA`, `./data` for the web version, or the desktop app's folder (see [desktop.md](desktop.md)). It is private and never committed.

```text
data/
  agent-token                  key for local agents (owner-only permissions)
  prompts/                     optional prompt overrides (see prompts/README.md)
  markets/                     markets and job sites the person added or changed
  people/<person>/
    config.yml                 name, languages, markets, follow-up days
    profile.yml                facts, each with an ID; history/ keeps previous versions
    goals.yml  salary.yml  stories.yml  growth.yml  searches.yml
    cv-general.json            general CV (mirrors docs/general)
    career.json  linkedin.json  explore.json  patterns.json  salary-advice.json   last AI results
    sources/                   imported CV / LinkedIn texts
    docs/<doc>/                meta.yml, doc.json, versions/<stamp>.json, exports/
    jobs/<job>/                job.md (original), job.yml, analysis.json, cv.json, messages.json,
                               application.json, interview.json, exports/, transcripts/
    companies/<slug>.yml       notes, signals, watch settings, monitor state
    inbox/<id>.json            proposals from agents and the company monitor
    chats/                     assistant and coach conversations
    tasks/  results/           prompts for agents and their answers
    trash/                     deleted jobs and documents
```

File names and field names are the on-disk format: renaming one breaks existing data. Writes are atomic (temporary file + rename). Nothing is deleted outright: jobs and documents go to `trash/`.

## AI

Three ways to run a task, all ending in the same validation:

| Mode | How |
|---|---|
| Direct (default) | The server runs an installed AI program with the person's own session. No API keys. The program runs without tools, in an empty temporary folder, with the prompt on stdin. |
| Connected app or agent | The app writes `tasks/<task>.md`. A chat app connected over MCP (Claude, ChatGPT) or Claude Code reads it with `get_task` and sends the JSON with `submit_task_result`; an agent working in the data folder writes `results/<task>.json` (see `AGENTS.md`). The app waits for the result and loads it. |
| Chat | The person copies the prompt into any chat and pastes the answer back. |

Every answer is parsed with the task's Zod schema (`core/schema.ts`), then checked against the profile: unknown evidence IDs, numbers that do not appear in the cited evidence, salary figures that are not in the person's data, and suggestions whose original text has changed since. The person sees these warnings next to each proposal.

Prompts are in [`prompts/`](../prompts/README.md). Untrusted content always goes inside `<data name="...">` blocks, with closing tags escaped. Contact details are only sent when importing a profile.

The only run with tools is "search my email": Claude Code with read-only Gmail/Outlook tools.

**Several programs at once** (`core/ai-routing.ts`): the person orders the connected programs and can pick one per use (profile, jobs, interviews, career, emails, assistant). Each request carries that route; `runAiRoute` tries the programs in order and moves on when one is not installed, not signed in, without access or at its usage limit. The response headers say which program answered and which were skipped, and the UI tells the person.

**Connecting chat apps** (`server/services/ai-apps.ts`): after a notice about what data is shared, CvMaker writes its MCP server into the app's settings (Claude desktop's `claude_desktop_config.json`, ChatGPT desktop and Codex's `~/.codex/config.toml`, or `claude mcp add-json` for Claude Code). Other settings are kept, the original file is backed up once, unreadable files are never overwritten, and disconnecting removes only CvMaker's entry. The desktop app passes its own executable (`CVMAKER_NODE`, run with `ELECTRON_RUN_AS_NODE`), so connected apps start the server without Node installed.

## Security

- The server listens on `127.0.0.1`. Every API request must have a `localhost` host, and cross-site browser requests are refused (CSRF and DNS rebinding).
- Ids from URLs are validated before touching the disk; paths with `..` are rejected.
- External agents only get `/api/agent/*` with a bearer token compared in constant time. With `/agent/inbox` they propose jobs and read a proposal's status. With `/agent/tasks` they list the AI tasks the person left for connected apps, read one (its instructions include profile data, never email or phone) and send its result, which is validated and then reviewed by the person. Task ids resolve only to `tasks/<task>.md` files of a person, job or document; nothing else in the data folder is reachable. The person grants this per app, after a notice about what is shared.
- Job links: http(s) only, no private or local addresses, every redirect validated before it is followed, an honest user agent, and sites that forbid automated reading (LinkedIn, Indeed, Glassdoor) are refused.
- PDFs are printed offline with JavaScript disabled.
- Imports from `.zip` reject paths that escape the person's folder.

## Background jobs

`src/instrumentation.ts` starts the scheduler when the server starts. Every hour it runs the company monitor, which checks watched companies once a day. Set `CVMAKER_NO_SCHEDULER=1` to disable it.
