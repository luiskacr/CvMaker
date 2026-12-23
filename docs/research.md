# Research notes

Summary of the product research done on December 8–9, 2026, kept for its conclusions and sources. Each item separates **facts** (with a source) from **decisions**.

## Applicant tracking systems (ATS)

**Facts.** An ATS can store candidates and jobs, parse CVs, keep form answers and support searches or AI-assisted review configured by the employer. Features differ by vendor and setup ([Lever parsing](https://help.lever.co/s/article/Understanding-Resume-Parsing), [Greenhouse parse failures](https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse), [Ashby AI-assisted review](https://docs.ashbyhq.com/ai-assisted-application-review)). Vendor docs prove what their product can do, not how common a practice is. No representative data was found for Costa Rican employers. Widely quoted figures ("75% rejected by ATS", "7.4 seconds per CV") come from small or commercial samples.

**Decisions.**
- CvMaker never talks about "passing the ATS", never predicts a rejection and never shows an ATS score.
- It checks what it can verify: the exported file contains all the text, in order, with readable contact data, standard section names, a reasonable size and page count. That measures our own extraction, not a real ATS.
- One column and chronological order are the prudent default, not a guarantee. Published template tests from vendors contradict each other ([Enhancv](https://enhancv.com/blog/two-column-resume-ats-test/) vs. [ATS Verification](https://atsverification.com/blog/ats-parsing-benchmark-2026/)).

## Assessing fit like a hiring manager

The AI structures the posting's requirements and compares each with evidence, inspired by structured selection practices ([OPM structured interviews](https://www.opm.gov/policy-data-oversight/assessment-and-selection/other-assessment-methods/structured-interviews)). It does not represent the employer, assign default weights, produce a global score or estimate a probability of interview. Logistics (location, permit, schedule) are shown apart from professional fit. The person can correct any requirement or assessment.

Bias safeguards: no judgments on age, photo, marital status, disability, nationality, accent or career breaks without a job-related reason; no "culture fit" claims ([EEOC on AI in employment](https://www.eeoc.gov/ai); Costa Rica's [Labor Code art. 404 and 408](https://www.pgrweb.go.cr/DOCS/NORMAS/1/NOVIGEN/L/1940-1949/1940-1944/1943/1F6D/118E33.HTML) on non-discrimination).

## Rejections

Response time does not reveal the mechanism: an automatic rejection can be delayed and a human can answer fast. Standard phrases ("we moved on with candidates more aligned") do not say why. CvMaker records stage, time and text, separates the stated reason from hypotheses, and only suggests profile changes from patterns repeated across several applications and reviewed by the person.

## Markets

CvMaker does not assume that a country decides language, CV length, photo, paper size, salary or work permit. It keeps the person's markets, but reads each job on its own: where the work happens, where payroll is, work mode and time zone, explicit permit requirements, required language and contract type. What a posting does not say is marked "to confirm" and becomes a question for the employer. Personal data such as photo, age or marital status stays out of the CV unless the person adds it.

A CINDE Jobs sample about English requirements in Costa Rica ([source](https://cindejobs.com/en/blog/what-level-of-english-do-multinationals-require-in-costa-rica)) is one portal's sample, not a market rate.

## Where to search

The initial catalog of job sites (now in `markets/*.json`) came from this research on 2026-12-09. Sources were mostly commercial guides; there is no independent ranking. The app does not show research dates: the catalog is meant to be extended by the community and by each person.

| Market | Sites | Sources |
|---|---|---|
| Costa Rica | LinkedIn, Computrabajo, elempleo, TopTrabajos, CINDE Jobs | [TopTrabajos](https://www.toptrabajos.com/cr/empleos?modality=remote), [elempleo](https://www.elempleo.com/cr/ofertas-empleo/), [CINDE Jobs](https://cindejobs.com/en) |
| United States | LinkedIn, Indeed, Dice, Built In, Wellfound, USAJOBS | [Money.com](https://money.com/best-job-search-sites/), [Workable](https://resources.workable.com/tutorial/job-sites-in-usa) |
| Canada | Job Bank, LinkedIn, Indeed, Wellfound | [Robert Half](https://www.roberthalf.com/ca/en/insights/research/best-job-sites-in-canada) |
| Germany | StepStone, WeAreDevelopers, XING, LinkedIn | [JOIN](https://join.com/en/blog/german-job-sites) |
| Spain, UK | InfoJobs, Tecnoempleo; Reed, Totaljobs, CWJobs | [Jobrise](https://jobrise.io/en/blog/best-job-boards-european-job-seekers-2026/) |
| Netherlands | Nationale Vacaturebank, Werk.nl, LinkedIn | [JOIN](https://join.com/en/job-boards/guides/best-job-sites-in-netherlands) |
| Remote | We Work Remotely, Remote OK, Wellfound; Torre and Get on Board for Latin America | [Built In](https://builtin.com/articles/platforms-for-hiring-remote-international-talent) |

Company careers pages are read through public APIs: SmartRecruiters (verified with [Walmart's careers page](https://careers.smartrecruiters.com/WalmartInc/walmart-technology)), [Greenhouse Job Board API](https://developers.greenhouse.io/job-board.html), [Lever postings](https://help.lever.co/s/article/Lever-Career-Site-Options) and the [Ashby posting API](https://developers.ashbyhq.com/docs/public-job-posting-api). Other pages: schema.org `JobPosting` data, then page text.

## Similar software

Reviewed from public docs on 2026-12-08, without installing anything. Open source: [career-ops](https://github.com/career-ops-hq/career-ops) (local job search with CLI agents), [Resume Matcher](https://github.com/srbhr/Resume-Matcher) (master CV and tailoring), [JobSync](https://github.com/Gsync/jobsync) (application tracker with MCP), [Reactive Resume](https://github.com/amruthpillai/reactive-resume) (CV editor). Commercial: Teal, Huntr, Jobscan, Rezi.

"CV with AI plus a board" is not new. What CvMaker can offer: every CV sentence linked to its evidence, rejections handled without invented diagnoses, Spanish and English CVs from the same profile, and plain files that a local agent can also work with.

## Agents and MCP

[MCP](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) is an open interface for tools; it does not guarantee that every client shows the same permissions. `AGENTS.md` and `CLAUDE.md` are instructions, not a security boundary. Hence: the MCP server only proposes jobs and reads their status; imported content is always treated as untrusted; changes are proposals approved in the app; no credentials or cookies go to an agent ([NSA MCP security considerations](https://media.defense.gov/2026/Jun/02/2003943289/-1/-1/0/CSI_MCP_SECURITY.PDF)).

## Hypotheses that still need data

- An evidence-backed profile reduces contradictions and the time needed to tailor a CV.
- People understand the difference between "not in the profile" and "does not have it".
- The local agent mode is simple enough for people who do not use a terminal; copy and paste may matter more than MCP.
- Interviews are the main outcome people want, rather than career clarity or saved time.
