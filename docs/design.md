# Interface design

Rules for every screen. Style: tidy like Notion, with shadcn/ui-like components. If a feature does not fit these rules, update this document before building it.

## Principles

1. **One main task per screen**, with one primary button.
2. **The next step is always visible:** empty states, notices and progress say what to do.
3. **The person decides:** AI proposes; changes are accepted one by one.
4. **Nothing is lost:** autosave, undo, and copies in `history/`.
5. **Show, don't explain:** real previews, thumbnails and diffs.
6. **Calm:** light background, little color, color only with meaning.

## Visual base

Values live in `src/app/globals.css` as CSS variables. Components never use raw colors.

| Variable | Light | Use |
|---|---|---|
| `--bg` | `#ffffff` | Page |
| `--sidebar` | `#f7f7f5` | Sidebar |
| `--muted` | `#f4f4f5` | Soft backgrounds, hover |
| `--border` | `#e4e4e7` | Borders |
| `--fg` / `--fg-muted` | `#18181b` / `#71717a` | Text |
| `--primary` / `--primary-soft` | `#17634d` / `#e8f3ee` | Main action, focus, selection |
| `--success` `--warning` `--danger` `--info` | `#15803d` `#a16207` `#b91c1c` `#1d4ed8` | Status text and icons; `-soft` versions for backgrounds |

**Dark mode** has its own value for every variable (not inverted colors). It follows the system unless the person picks light or dark in Settings; the choice is applied before the first paint. Every new color needs a dark version. CVs and thumbnails are always shown on white paper.

**Type:** system font. Page title 24/600, section title 16/600, body 14/400 (line height 1.5), labels and help 13, badges 12/500.

**Space and shape:** 4 px scale (4, 8, 12, 16, 24, 32, 48). Radius 8 px on controls, 12 px on cards. Shadows only on floating elements.

**Icons:** [Lucide](https://lucide.dev), 16 px, stroke 2. An icon replaces text only with an `aria-label`.

## Layout

- 240 px sidebar; below 900 px it opens with a button.
- Each page: title, one line of description, and its primary action on the right. Content up to 1440 px.
- Work screens (CV, job) use the full width with side panels.
- Routes are real (`/p/ana/cv`), so Back and links work.

## Components

All in `src/ui/kit.tsx`. Do not create a new one if an existing one fits.

| Component | Rules |
|---|---|
| `Button` | `primary` (one per screen), `secondary`, `ghost`, `danger`; `sm`/`md`; optional icon; `loading` |
| `IconButton` | Always `aria-label` and `title` |
| `Card`, `Fold` | Group a topic; `Fold` shows a summary when closed |
| `Field` | Label above, help below, error with icon |
| `Badge` | Short status; never color alone |
| `Tabs` / `Segmented` | Sibling views; never for ordered steps |
| `Dialog`, `useConfirm` | Confirm, choose, short forms; `Esc` closes. Never `window.confirm()` |
| `Toasts` | Short confirmations; errors stay next to the action |
| `Callout` | In-page notices: info, success, warning, danger |
| `Empty` | Icon, one sentence and the action that resolves it |
| `Meter`, `SplitBar` | Charts (see below) |

## Patterns

- **Saving:** every change saves itself about 600 ms after typing (`useAutosave`). The header shows *Saving…*, *Saved* or the error with *Retry*. Leaving with pending changes warns.
- **AI proposals:** shown as a diff (current text struck through, proposal in green) with reason, requirement and evidence. Actions: *Accept*, *Edit*, *Discard*. *Accept all* only includes proposals without warnings.
- **AI is optional and always visible as such.** Everything essential (profile, CV, jobs, tracking, calendar, metrics) works without AI. Every AI action carries the AI mark (`AiBadge`, or the "AI: …" chip next to `AiTask` buttons), so people can tell what AI does from what works on its own.
- **AI modes** are chosen once in Settings, in plain language, and remembered on the computer (`useAiMode` in `src/ui/ai.tsx`): *No AI* (AI actions are replaced by a short note with a link to turn it on), *With a chat* (copy and paste into ChatGPT, Claude or Gemini; nothing to install), *Automatic* (an AI program on this computer; falls back to chat if none is found) and, under Advanced, *With an agent*. Technical details (models, other programs, MCP and keys) live under "Advanced", never in the main view.
- **Every AI step has a manual path.** When AI is off, screens that start with an AI action show what the person can do by hand instead (write the profile, read the posting, log the application).
- **Asking the AI (`AiTask`):** a button that says what it produces ("Analyze job") with the AI chip next to it; the chip opens the mode switch. Running state shows elapsed time and Cancel. Always say that the text leaves the computer, except with local AI.
- **Getting started:** Home first asks whether to use AI (no AI, chat or a program), right on the page; with a program, the step stays open until a connection test works. Then numbered, clickable steps: the essentials (no AI), then "Faster with AI (optional)". Each step says why it matters and opens the page where it is done.
- **Guided tour and manual:** the first launch runs a short tour of the sidebar (driver.js, `src/ui/tour.tsx`), styled with the app's tokens (`.cvm-tour`). Help holds the manual (`src/core/manual.ts`): each step can open its page and point at an element. Elements the tour or the manual point at carry `data-tour="…"` (or `tour` on `Card`).
- **Refining a result:** below every AI result, a box to ask for changes; requests accumulate in order and can be cleared.
- **Chat:** for open questions about existing data. It only advises; it never changes data.
- **Screen states:** empty (`Empty` with the next action), loading (skeletons, never a blank screen), error (`Callout` saying what happened and how to continue).
- **Destructive actions:** a dialog naming what is deleted, and a `danger` button. Prefer moving to the trash.

## Writing

- Spanish uses *usted*. Buttons start with a verb ("Create CV").
- Sentence case. No colons in titles. One idea per sentence, no jargon; explain "ATS" the first time.
- Errors say what happened and what to do, without blame.
- No visible text in code: every text is a key in `src/locales/<lang>.json`, used as `t('namespace.key')`.
- Write for any country. Local details (job sites, currency, paper size) come from the person's markets, not from the text.
- Short local dates: "8 dic 2026", "Dec 8, 2026".

## Charts

Pick the form first, color last.

| Data | Form |
|---|---|
| One current number | Number with a label |
| Progress against a total | `Meter` |
| A total split into states | `SplitBar` with a legend |
| Comparing amounts | Sorted horizontal bars |
| Change over time | Line |
| Ranges against own values | Range bars on a shared axis, with labeled lines |
| Many categories | Table |

No donuts, pies, gauges, 3D or dual axes. Bars 8 px high with rounded ends. Color never goes alone: it comes with an icon or a label. Every chart has a title and alternative text with the numbers. Status colors: meets `#0aac23` ✓, partial `#fbb315` ◐, missing `#dc3c3d` ✕, unknown `#a1a1aa` ?. Other series: blue `#257de0`, orange `#f47230`, aqua `#00b894`; more than three series become a table.

## Accessibility

AA contrast (4.5:1 text, 3:1 icons and control borders). Everything works with the keyboard and has a visible 2 px focus ring. Touch targets at least 32 px. Notices in `aria-live`; dialogs trap and return focus. No animation when the system asks for reduced motion. Decorative icons are `aria-hidden`.

## Before finishing a feature

- [ ] Uses `kit.tsx` and CSS variables; no raw colors.
- [ ] Has a title, a description and one primary action.
- [ ] Has empty, loading, error and ready states.
- [ ] AI actions show the AI mark and have a manual path when AI is off.
- [ ] Saves itself or says clearly that it does not.
- [ ] Works with the keyboard and has labels.
- [ ] Texts added to every locale file (`npm test` checks it).
- [ ] Checked at 1440 and 1024 px wide.
