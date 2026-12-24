# Security

CvMaker keeps personal data (CVs, job applications, emails) on the person's computer. This page is the threat model, what protects each part, and the last review. Report vulnerabilities privately (see [CONTRIBUTING.md](../CONTRIBUTING.md#reporting-security-issues)); never in a public issue.

## Threat model

| Who | What they could try | Protection |
|---|---|---|
| A website the person visits | Read or change data through `localhost:4310` (CSRF, DNS rebinding) | The API answers only `localhost` hosts, refuses cross-site requests and foreign origins |
| Another program or account on the same computer | Read the data through the local API, which bypasses file permissions | Session key: the server only answers requests that carry it, and only the app's window (HttpOnly cookie) or the browser opened by the launcher get it |
| A malicious posting, email, CV or AI answer | Run commands, read local services, inject script into the page, plant instructions | AI programs run without tools and without a shell; text is escaped; strict CSP; links cannot reach local addresses; content is marked untrusted for AIs |
| A crafted `.zip` | Escape the data folder, fill the memory, plant AI tasks | Paths validated, sizes checked before decompressing, `tasks/` and `results/` skipped |
| A connected chat app or agent | Read more than the tasks it was given | Token required; task ids resolve only to `tasks/*.md`; results validated and reviewed by the person; granted per app after a notice |

Out of scope: someone who already runs code as the same user (they can read the files directly), and a compromised AI provider (what it receives is limited to what each task needs).

## How each part is protected

- **Local server:** listens on `127.0.0.1`. `src/server/http/security.ts` checks host, origin and `sec-fetch-site`, then the session key (`CVMAKER_SESSION_KEY`, compared in constant time). The desktop app creates a new key on every launch; the web launcher keeps one in `data/session-key` (mode 0600). `/api/agent/*` uses the agent token instead.
- **Desktop window (Electron):** `contextIsolation`, `sandbox`, no Node in pages, a two-function preload. Every window (including those it opens) can only navigate within CvMaker; other links open in the browser; `<webview>` is refused. Permissions: only the microphone (audio only) for CvMaker's pages; everything else is denied.
- **Page:** Content Security Policy with `connect-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'`, plus `nosniff`, `no-referrer`, `SAMEORIGIN` and a restrictive Permissions-Policy (`next.config.ts`). CV and letter HTML escape every text; languages and paper sizes are validated enums.
- **AI programs:** run in an empty temporary folder, without tools, with the prompt on stdin. On Windows, npm/pnpm `.cmd` shims are never run through `cmd.exe` with untrusted text ("BatBadBut"): CvMaker reads the shim and starts its script with Node directly; an unreadable shim only gets plain arguments. Model names are limited to the characters real names use.
- **Links (job postings, company portals):** http(s) only; every redirect re-checked; the host and every address it resolves to must be public (IPv4, IPv6, IPv4-mapped IPv6, numeric forms); responses read with a 5 MB cap; LinkedIn, Indeed and Glassdoor refused.
- **Files:** saved atomically with mode 0600 in folders with mode 0700 (POSIX). Uploads have type and size limits. Imports never overwrite an existing person.
- **PDFs:** printed by the installed Chrome or Edge with JavaScript disabled and offline.
- **Connected apps:** CvMaker writes its MCP entry into the app's settings only after a notice about shared data; it keeps other settings, backs up the original and never overwrites an unreadable file.
- **Updates:** see [desktop.md](desktop.md#updates).

## Review of December 2026

A full review of the desktop app found and fixed:

| Severity | Finding | Fix |
|---|---|---|
| High (Windows) | AI programs installed with npm (`.cmd`) ran through `cmd.exe`; Grok received the prompt (untrusted text) as an argument, which `cmd.exe` re-parses | Shims are resolved and run with Node, no shell; unreadable shims refuse untrusted text |
| High | Any program or other account on the computer could read all personal data through the local API (no credentials when no browser headers were sent) | Session key, given only to the app's window or the launcher's browser |
| Medium | Links could reach local services through public names resolving to private addresses, or IPv4-mapped IPv6 | DNS-aware check with full IPv4/IPv6 classification on every hop |
| Medium | The Electron window granted every permission request (camera, location, notifications…) by default | Only the microphone, audio only, for CvMaker's pages |
| Medium | Windows opened by the app (PDFs) did not inherit the navigation rules | Rules applied to every web contents; `<webview>` refused |
| Medium | No Content Security Policy: injected script could have sent data anywhere | Strict CSP and security headers |
| Low | Data import decompressed everything before checking sizes (zip bomb) and imported pending AI tasks | Sizes checked first; `tasks/` and `results/` skipped |
| Low | Responses from links were read whole before the size check | Streamed with a cap |
| Low | Data files were created with the default permissions | 0600 files, 0700 folders |
| Low | Model names went to AI programs unchecked | Limited to model-name characters |
| Info | Electron 45.7.0 | Updated to 45.8.2 |

Checked without findings: escaping in CV and letter HTML, path validation, constant-time token comparison, PDF isolation, the agent token's file mode, and the production dependencies (`npm audit --omit=dev`: 0 vulnerabilities).

**Known and accepted:**

- Build tools (electron-builder and its dependencies) report advisories that only an incompatible major update fixes. They run on the maintainer's or CI's machine with trusted inputs and do not ship in the app.
- The apps are not signed with Apple or Microsoft certificates yet, so the system warns on first launch. Updates are verified with CvMaker's own signature (see [desktop.md](desktop.md#updates)).
- `script-src` allows inline scripts (Next.js needs them without per-request nonces). `connect-src 'self'` still keeps injected code from sending data out.
- In development (`npm run dev`) there is no session key.
