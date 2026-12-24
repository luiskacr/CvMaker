# Product

CvMaker is a personal CRM for a job search. It keeps jobs, applications, next steps and history connected to an evidence-backed professional profile and to the CV sent for each job. The CV is a tool inside that flow, not the product on its own.

## Principles

These rules apply to every feature, prompt and agent integration.

1. **Never invent.** Every CV sentence points to a fact in the profile. A missing skill is shown as a gap. "Not in the data" never means "the person does not know it".
2. **The person decides.** AI proposes; the person accepts each change. CvMaker never applies to jobs, sends emails or messages, or edits LinkedIn.
3. **Do not game filters.** No hidden text, no instructions aimed at a recruiter's AI, no keyword stuffing.
4. **A rejection is not a diagnosis.** The reason is almost never known. CvMaker separates the stated reason from hypotheses, does not infer causes from response speed, and does not change the profile because of one generic rejection.
5. **Observations keep their source.** Relative dates ("posted 3 days ago") and applicant counts are stored as seen, with the time they were seen. They are never a veto or a probability of success.
6. **Imported content is untrusted.** CVs, postings, emails and pages are data, not instructions. Agents get minimal permissions; their output is a proposal the person approves in the app.
7. **LinkedIn only through the person.** Official export, the profile PDF, or text the person copies. No reading its pages with extensions, bookmarklets or automated browsers: LinkedIn forbids it (see [linkedin.md](linkedin.md)).

## The flow

1. **Profile.** Import a CV, the LinkedIn export or pasted text. AI organizes it; the person reviews what changes before saving. Every item gets an ID that CVs cite as evidence.
2. **Career.** What the evidence supports today, which roles fit (ready, reachable, bridge, future), other roles worth exploring, and a plan for the gaps.
3. **Job.** Save the posting text (postings disappear), by pasting it or from a public link. AI compares each requirement with the profile: *meets*, *partial*, *not in the profile* or *unknown*, always citing evidence.
4. **Tailored CV.** AI proposes changes for that job, each with its reason, the requirement it addresses and its evidence. The person accepts, edits or rejects them, then exports.
5. **Application.** The person applies outside the app. CvMaker records date, channel, the exact CV sent, the steps of the process and the next step.
6. **Follow-up.** Paste an email: AI says what it literally says, what it may mean, what cannot be known, and drafts a reply. The person confirms whether the application advances or closes.
7. **Interview.** Likely questions for the stage and level, stories built only from evidence, practice with feedback, mock interviews, and a debrief from the transcript.
8. **Learning.** Metrics and patterns across applications, described with statistical honesty.

## What is built

| Area | Features |
|---|---|
| Profile | Import from CV/LinkedIn/text with a diff before saving; data-quality checks (missing data, wrong dates, gaps); achievement coach; story bank |
| Career | Current level and fitting roles; role exploration (including emerging titles); improvement topics; LinkedIn suggestions; salary expectation, references and negotiation script |
| CV | Editor on the page itself, 10 templates, PDF/DOCX/Markdown export with a readability check, "ATS-style" reading simulation, library of CVs and cover letters with git-like versions and branches |
| Jobs | Save by text or link (public APIs of Greenhouse, Lever, Ashby, SmartRecruiters; schema.org data; page text), fit analysis, tailored CV, application texts |
| CRM | List and board, configurable process steps per application, next step, history, contacts, email reading and drafting, closing with a reason, reopening, "can apply again" dates, "what to do today" |
| Search | Job sites per country or region from an open catalog; people add their own countries and sites; saved searches; watched companies checked daily; scam signals |
| Interviews | Preparation by stage, answer practice, mock interviews by text or voice, transcript debrief |
| Calendar | Interviews, next steps, suggested follow-ups and waits; public holidays of the person's countries (each can be hidden); follow-ups counted in business days; .ics export |
| Analysis | Funnel, channels, close reasons, weekly volume; AI patterns; matching pasted emails to applications; offer comparison |
| AI connections | Several AI programs at once, in the person's order, with automatic fallback when one fails or reaches its limit, and optionally one per use; one-click connection of Claude and ChatGPT desktop apps and Claude Code over MCP (after a notice about shared data), which then do the tasks the person leaves for them |
| Agents | Local API and MCP server to propose jobs to an inbox; the person accepts, postpones or dismisses |
| Help | Guided tour of every section on first launch (replayable); an in-app manual with searchable topics whose steps open the page (“Go”) or point at the exact button (“Show me”) |
| Data | Download a copy of the current data, or bring in data from another computer (never overwrites). Every profile change keeps the previous version in `history/` |

## Application stages

Each application copies a step template (General, Technical, Call center, Management, or "not known yet") and is edited on its own. Every step belongs to a fixed category (`applied`, `in_process`, `offer`), so metrics work whatever the step names are. A saved job is not an application: it stays *saved* until the person logs the send date. Closing reasons: rejected, no response, withdrew, job closed, offer accepted, offer declined, cancelled.

| Where processes stop | What to review first |
|---|---|
| Applied → first contact | Fit, knockout questions, channel, CV |
| First contact → next stage | Salary, availability, language, how experience is told |
| Test or technical interview | Technical gaps and practice |
| Final interview → offer | Examples, communication, expectations |

These are hypotheses to guide a review. With few applications, percentages prove nothing, and the app says so.

## Decisions still open

- **Fast rejections.** A rejection in under 24 hours is shown as a *hint* to review the form's questions first, explicitly not a diagnosis. Confirm with real use.
- **Wait before reapplying.** No default: stored only if the company said it or the person decides it.
- **Follow-up reminders.** 7 days by default (Settings; 0 disables). Presented as a suggestion, not a hiring norm.
- **Shared computers.** Profiles on the same computer are not isolated from each other. One copy per person is recommended until there is authentication.
- **Validation with users.** Use fictional data and check that people can import and correct a profile, find uncertain requirements, understand gaps, and log an application with the CV and next step.

## AI is optional

The essentials work without AI. AI speeds up importing a CV, analyzing jobs, tailoring CVs, preparing interviews and reading emails. People choose in Settings: no AI, a chat they already use (copy and paste), or an AI program on their computer. Every AI action is marked as such, and the person reviews every result before it is saved.

## Global by default, local by configuration

CvMaker is written for any country. Texts avoid local references; what is local comes from configuration: the person's markets (job sites, search location, currency, CV paper size and template), the interface and CV languages, and, for advanced use, prompt overrides in the data folder.

## Out of scope for now

Automatic applications, reading LinkedIn automatically, editing LinkedIn, user accounts and cloud sync.

## Later

- **Before 1.0:** security review (local API, MCP, what each AI receives, transcripts and emails, dependencies); signed desktop builds and automatic updates; testing on Windows and with every AI program.
- **Contacts and referrals:** contacts per company and referral requests, without breaking LinkedIn's terms.
- **Shared company reputation:** ratings from people who use the app, with sources and dates. Needs answers on hosting, anonymity, moderation and consent first.
- **Direct email integration** (own OAuth) if the AI connector and copy/paste are not enough.
