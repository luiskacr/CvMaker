# LinkedIn

Reviewed on December 8, 2026. Not legal advice.

## Decision

Reading a LinkedIn page with an extension, bookmarklet, script or automated browser is technically possible after a user action, but LinkedIn [explicitly forbids](https://www.linkedin.com/help/linkedin/answer/a1341387/prohibited-software-and-extensions) software (including plugins, extensions and scripts) that copies or scrapes its services and profiles, and forbids getting around its controls ([User Agreement §8.2](https://www.linkedin.com/legal/user-agreement)). There is no published exception for copying one's own profile. So **CvMaker never automates or instruments LinkedIn**, and contributions that do will not be accepted.

What CvMaker supports, always started by the person:

1. **Official data export** (Settings & Privacy → Data privacy → Get a copy of your data). From the ZIP, CvMaker only reads profile files (`Profile.csv`, `Positions.csv`, `Education.csv`, `Skills.csv`, `Certifications.csv`, `Languages.csv`, `Projects.csv`), never messages or connections.
2. **The profile PDF** ("Save to PDF"), when LinkedIn offers it.
3. **Text the person selects and copies.**

The app never reads the LinkedIn tab, receives cookies or touches the session. Job postings from LinkedIn, Indeed and Glassdoor are also copied and pasted: the job fetcher refuses those sites.

## Techniques and why not

| Technique | Why not |
|---|---|
| Browser extension reading the page | Listed by LinkedIn as prohibited software |
| Bookmarklet | Same rule; also fragile and often blocked by the site's CSP |
| Playwright / Selenium | Automation; reusing a logged-in state means handling secrets that can impersonate the account |
| HTTP scraping (Python, Scrapy) | Would need session cookies or private endpoints: account and security risk |
| LinkedIn API | Not a general API for personal profiles or arbitrary job postings; access requires approval |

Never extract or share cookies, never get around CAPTCHAs, rate limits or detection, and never use private endpoints.

## Improving the profile

Career → Improve LinkedIn:

1. Optionally pick the LinkedIn copy among the imported sources (the app suggests the one that looks like LinkedIn). Without one, suggestions come from the master profile.
2. AI proposes the headline, About, each experience, top skills, Featured, and a checklist of non-text settings (custom URL, photo, "Open to work" for recruiters only...). Each proposal shows its evidence.
3. The person copies each text into LinkedIn by hand and marks it done. CvMaker never publishes anything.

## Job postings seen on LinkedIn

- Store the text as received, the link, and when it was captured. Store a posting date only if it is explicit, and keep "posted X days ago" as an observation of that moment.
- Applicant counts are stored as seen (label, number, date). They do not count qualified candidates or external ATS applications, and are never used to discourage applying.
- Company checks show signals and sources with dates (official site, email domain, the official company registry of the country, reviews with context, and scam signals from the [FTC](https://consumer.ftc.gov/consumer-alerts/2025/07/job-scammers-are-looking-hire-you)). Never an opaque "legitimate company" score.
