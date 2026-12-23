# Markets

Countries and regions where people look for work, each with its job sites. One JSON file per market; the file name is the market id. Contributions for new countries are welcome.

```json
{
  "id": "cl",
  "name": { "en": "Chile", "es": "Chile" },
  "place": "Chile",
  "country": "CL",
  "currency": "CLP",
  "paper": "Letter",
  "cvTemplate": "harvard",
  "sites": [
    {
      "name": "Laborum",
      "url": "https://www.laborum.cl",
      "kind": "general",
      "note": { "en": "General job board.", "es": "Bolsa de empleo general." },
      "searchUrl": ""
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `id` | Lowercase letters, numbers and dashes. Same as the file name |
| `name` | Name per language code. Missing languages fall back to English |
| `place` | Location text used in job searches ("Deutschland", "Remote") |
| `country` | ISO 3166-1 alpha-2 code, so company job APIs can filter by country. Empty for regions |
| `currency` | ISO 4217 code suggested for salaries |
| `paper` | `Letter` or `A4` for CVs |
| `cvTemplate` | Suggested CV template id (see `src/core/templates.ts`) |
| `sites[].kind` | `general`, `tech`, `remote`, `gov`, `startup` or `multinational` |
| `sites[].note` | Short, neutral description, per language |
| `sites[].searchUrl` | Optional search link with `{query}` and `{place}`. Without it, the app uses a web search limited to the site |
| `holidays` | Public holidays as rules (below). Shown in the calendar and skipped when counting business days for follow-ups |

Holiday rules are computed for any year (`src/core/holidays.ts`):

| Rule | Example |
|---|---|
| Fixed day | `{ "name": { "en": "Christmas Day" }, "date": "12-25" }` |
| Days from Easter Sunday | `{ "name": …, "easter": -2 }` (Good Friday) |
| Nth weekday of a month (`weekday` 0 = Sunday, `nth` -1 = last) | `{ "name": …, "month": 11, "weekday": 4, "nth": 4 }` |
| Last weekday before a day | `{ "name": …, "month": 5, "weekday": 1, "before": 25 }` |
| Moved to Monday | `"moveToMonday": true` |
| Observed on a weekday when it falls on a weekend | `"weekend": "next"` (next weekday) or `"nearest"` (Friday/Monday) |
| Moved when it falls on a Sunday | `"ifSunday": -1` |

List the holidays that apply nationwide. Regional holidays vary; people can add them to their own copy of the market.

Guidelines:

- List sites people in that market actually use. Keep notes factual and short; no dates or rankings.
- Never add a site whose terms forbid automated reading as something the app reads: CvMaker only opens links. LinkedIn, Indeed and Glassdoor are opened in the browser and the person copies the text.
- `npm test` validates every file.

People can also add markets and sites from the app (Search → Where to search). Those are saved in `<data folder>/markets/` and take precedence over the files here, so local needs never require changing the code.
