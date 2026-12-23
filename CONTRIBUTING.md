# Contributing

Thanks for helping. Before you start, read [docs/product.md](docs/product.md): its principles (never invent facts, the person decides, no LinkedIn automation) are not negotiable, and pull requests that break them will not be merged.

## Issues

Every issue uses one of the forms in [`.github/ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE); blank issues are disabled. Choose the one that fits:

| Form | Use it for |
|---|---|
| **Bug report** | Something does not work as expected. Asks for steps to reproduce, where it happens (desktop or web), system, AI mode and logs. |
| **Feature request** | An idea or improvement. Asks for the problem, the proposal and whether it needs AI (essentials must also work without it). |
| **Country, job sites or holidays** | Adding or fixing a market in `markets/`. Asks for sources (official holiday lists, the site itself). |
| **Translation** | A new language or better texts in `src/locales/`. |

Remove personal data (names, emails, CV text) from anything you paste. Security vulnerabilities are never reported as issues: see [Reporting security issues](#reporting-security-issues).

## Pull requests

1. Set up the project: [docs/development.md](docs/development.md).
2. For anything larger than a small fix, open an issue first so the approach can be agreed on.
3. Create a branch and keep the change focused.
4. Add or update tests. User-facing behavior is tested through the API in `test/flows/`; pure rules in `test/unit/`. Do not use real personal data, and do not test the quality of AI output.
5. Run `npm run check` (typecheck, Prettier and tests).
6. Open the pull request and **fill in the template** ([`.github/pull_request_template.md`](.github/pull_request_template.md)).

### The template is required

Every pull request description must follow the template. The **Pull request template** check ([`.github/workflows/pr-template.yml`](.github/workflows/pr-template.yml)) runs on every pull request and fails unless:

- the **Summary** and **How was this tested** sections are filled in (the template comments do not count);
- at least one **Type of change** is marked with `[x]`;
- every item of the **Checklist** is marked with `[x]`.

If the check fails, edit the description: it runs again automatically. You can check a description before opening the pull request:

```bash
node scripts/check-pr.mjs < my-description.md
```

Interface changes also need screenshots (before and after, at 1440 and 1024 px wide). A pull request is merged when the **CI** and **Pull request template** checks pass and a maintainer approves it.

> **Maintainers:** in GitHub → Settings → Branches, protect `main` and mark **CI / check** and **Pull request template / description** as required status checks. This is what makes the template mandatory: GitHub alone cannot force it.

## Guidelines

- Code, comments and docs in English. Visible text goes in every file of `src/locales/` and is used by key (see [docs/development.md](docs/development.md#languages)).
- New countries, job sites or holidays go in `markets/` (see [markets/README.md](markets/README.md)). Translations into new languages are very welcome.
- Respect the layers in [docs/architecture.md](docs/architecture.md): `src/core` stays pure, the UI never imports from `src/server`.
- Prompts live in `prompts/`. When you change what a prompt asks for, update its schema in `src/core/schema.ts`.
- Follow [docs/design.md](docs/design.md) for interface changes.
- Do not change on-disk file or field names without a migration: people's existing data must keep working.

## License of contributions

CvMaker is licensed under the [AGPL-3.0](LICENSE). By contributing, you agree that your contribution is licensed under the same terms.

## Reporting security issues

Please do not open a public issue for vulnerabilities. Contact the maintainers privately with the details and steps to reproduce.
