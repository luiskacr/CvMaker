# Prompts

Every instruction CvMaker sends to an AI lives here, as plain Markdown, so prompts can be improved without touching code.

| File | Used for |
|---|---|
| `task.md` | Frame shared by every task: instructions, rules, schema and data |
| `tasks/<task>.md` | What each task asks for (`job`, `tailor`, `career`...) |
| `shared/*.md` | Pieces included by other prompts |
| `chat/*.md` | Job assistant and achievement coach conversations |
| `system/*.md` | Connection test, mail connector and CLI wrapper |

## Syntax

- `{{name}}` is replaced by a value the code provides (`language`, `markets`, `date`, `schema`, `data`...). A placeholder the code does not provide is an error, so typos are caught by the tests.
- `{{> shared/rules}}` includes another prompt file (without `.md`).

## Rules every prompt must keep

- Never ask the model to invent facts, numbers, titles or rejection reasons. Missing data is "not in the data", not "the person does not know it".
- Personal data, job postings, emails and transcripts are always passed inside `<data name="...">` tags and treated as untrusted. The code escapes `</data` inside them.
- The answer is JSON that matches the task's schema in `src/core/schema.ts`. If you change what a prompt asks for, change the schema too.

## Trying changes without rebuilding

Copy a file to `<data folder>/prompts/` with the same relative path (for example `data/prompts/tasks/job.md`). That copy takes precedence over the bundled one, and changes apply on the next request. Delete it to go back to the default. The desktop app's data folder is shown in Settings.

Run `npm test` after editing: it checks that every task has a prompt and every placeholder is known.
