<div align="center">

<img src="desktop/build/icon.png" alt="CvMaker" width="112" />

# CvMaker

**Your job search, organized.** Evidence-backed CVs, every application tracked, and AI only when you want it.
Everything runs on your computer.

[![Status: beta](https://img.shields.io/badge/status-beta-orange)](#status-beta)
[![Release](https://img.shields.io/github/v/release/luiskacr/CvMaker?color=17634d)](https://github.com/luiskacr/CvMaker/releases/latest)
[![CI](https://github.com/luiskacr/CvMaker/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/luiskacr/CvMaker/actions/workflows/ci.yml)
[![Node 24](https://img.shields.io/badge/node-24-3c873a?logo=node.js&logoColor=white)](https://nodejs.org)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![Desktop](https://img.shields.io/badge/desktop-macOS%20%7C%20Windows-17634d)](docs/desktop.md)
[![Languages](https://img.shields.io/badge/UI-Espa%C3%B1ol%20%7C%20English-17634d)](docs/development.md#languages)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-17634d)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](CONTRIBUTING.md)

[Features](#features) · [Quick start](#quick-start) · [AI is optional](#ai-is-optional) · [Any country, any language](#any-country-any-language) · [Docs](docs/README.md) · [Contributing](#contributing)

<img src="docs/images/dashboard.png" alt="CvMaker home: application stages, what to do today, the next 14 days and recent jobs" width="900" />

</div>

<a id="status-beta"></a>

> [!WARNING]
> **CvMaker is a beta (0.x).** It works and is used every day, but it is still in development: expect bugs, and things may change between versions. Download a copy of your data now and then (Settings → Your data), and please [report what you find](https://github.com/luiskacr/CvMaker/issues/new/choose). Version 1.0 will mark the first stable release.

## Why CvMaker

Looking for a job means juggling postings, CV versions, emails, interviews and follow-ups. Most tools either generate CVs or track applications, and many send your data to someone else's cloud. CvMaker does both, locally:

- **Never invents anything.** Every sentence in your CV points to a fact in your profile. A missing skill shows up as a gap, not as a made-up claim.
- **You decide.** AI proposes; you accept change by change. CvMaker never applies, sends emails or edits LinkedIn for you.
- **Your data stays yours.** Plain files in a folder on your computer. No accounts, no cloud.

## Features

<table>
<tr>
<td width="50%">

**Profile and CVs**
- Write your experience once, or import your CV or LinkedIn PDF.
- CV editor on the page itself, 10 templates, PDF, Word and Markdown.
- A library of CVs and cover letters with git-like versions and branches.
- A readability check of every exported file.

</td>
<td width="50%">

<img src="docs/images/cv-editor.png" alt="CV editor" />

</td>
</tr>
<tr>
<td width="50%">

<img src="docs/images/job-tracking.png" alt="Application tracking" />

</td>
<td width="50%">

**Jobs and applications**
- Save postings by text or public link (Greenhouse, Lever, Ashby, SmartRecruiters…).
- Track every application: steps, next step, contacts, emails and history.
- A board, "what to do today" and follow-up suggestions in business days.
- Metrics, patterns and offer comparison.

</td>
</tr>
<tr>
<td width="50%">

**Calendar with holidays**
- Interviews, next steps, follow-ups and reapply dates in one place.
- Public holidays of the countries you are looking in, each one can be hidden.
- Export to Google Calendar, Outlook or Apple Calendar (.ics).

</td>
<td width="50%">

<img src="docs/images/calendar.png" alt="Calendar with public holidays" />

</td>
</tr>
</table>

Also: interview preparation and mock interviews (text or voice), career analysis, LinkedIn suggestions, salary preparation, saved searches, companies checked daily for new postings, and an inbox where other agents can propose jobs (local API and MCP).

## Quick start

**Download** the Mac or Windows app from the [latest release](https://github.com/luiskacr/CvMaker/releases/latest) (see [first launch](docs/desktop.md#install)).

**Build the desktop app (macOS)**, with [Node 24](https://nodejs.org):

```bash
git clone https://github.com/luiskacr/CvMaker.git && cd CvMaker
npm ci
npm run desktop:install   # builds CvMaker.app and installs it in /Applications
```

Windows installers, the data folder and more in [docs/desktop.md](docs/desktop.md).

**Web version:** install Node 24 and Chrome or Edge, then open `start-mac.command` (macOS) or `start-windows.bat` (Windows). CvMaker opens at `http://localhost:4310`.

**Development:**

```bash
npm ci
npm run dev      # http://127.0.0.1:4310
npm run check    # typecheck, format and tests
```

On first launch, a short guide walks you through the essentials: profile → CV → first job → first application.

## AI is optional

<img src="docs/images/ai-settings.png" alt="AI settings: no AI, with a chat, or automatic" width="100%" />

Everything essential works without AI. When you want it, AI imports your CV, analyzes postings, tailors the CV, prepares interviews and reads emails, and every result is shown for you to review. Choose how in Settings:

| Mode | How it works |
|---|---|
| **No AI** | AI buttons are hidden. |
| **With a chat** | Copy the instructions into ChatGPT, Claude or Gemini and paste the answer back. Nothing to install. |
| **Automatic** | Uses the AI programs already on your computer with your own session: Claude Code, Codex, Gemini, GitHub Copilot, Antigravity, Grok, or local models with Ollama and LM Studio. No API keys. Connect several: CvMaker uses them in your order and switches to the next one if one fails or reaches its limit. You can also pick one per use. |
| **Connected app** | Connect the Claude or ChatGPT desktop app you already use with one click (MCP). Tell it “Do my pending CvMaker tasks” and the results come back to CvMaker for you to review. |

Before connecting any AI, CvMaker shows what data is shared and with whom. Prompts live in [`prompts/`](prompts/README.md) as Markdown, so they can be improved without touching code.

## Any country, any language

- **Countries and job sites** are data files in [`markets/`](markets/README.md): job sites, currency, CV paper size and public holidays. Add your own from the app, or contribute a country.
- **Languages** are JSON files in `src/locales/` (Spanish and English today). [Adding a language](docs/development.md#languages) is translating one file.

## Built with

[Next.js](https://nextjs.org) · [React](https://react.dev) · [TypeScript](https://www.typescriptlang.org) · [Zod](https://zod.dev) · [Electron](https://www.electronjs.org) · [Lucide](https://lucide.dev) · PDF printing with the installed Chrome or Edge through [Playwright](https://playwright.dev).

## Documentation

| | |
|---|---|
| [Product](docs/product.md) | What CvMaker does and its principles |
| [Architecture](docs/architecture.md) | Layers, patterns, data layout, AI and security |
| [Security](docs/security.md) | How your data is protected, and the last security review |
| [Development](docs/development.md) | Setup, tests, languages, markets, common changes |
| [Design](docs/design.md) | Interface rules and components |
| [Desktop app](docs/desktop.md) | Install and build installers |
| [LinkedIn](docs/linkedin.md) | What CvMaker does and does not do with LinkedIn |

## Contributing

Contributions are welcome: translations, countries and job sites, fixes and features. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. CvMaker's principles (never invent facts, the person decides, no LinkedIn automation) are not negotiable.

## Privacy

Your data never leaves your computer unless you use AI, and then only what each task needs goes to the AI program you chose (never your email or phone, except when importing your own CV). Never commit or share your data folder.

## License

CvMaker is free software under the [GNU Affero General Public License v3.0](LICENSE). You can use, study, change and share it. If you distribute a modified version, or offer it to others over a network, you must publish its source code under the same license.

Copyright (c) 2026 Luis Carlos Porras Castro. CvMaker comes without any warranty; AI results are suggestions that you review before using them.
