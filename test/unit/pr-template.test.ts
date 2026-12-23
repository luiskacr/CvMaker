/** The PR description check used by CI: the template itself must fail until it is filled in. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { checkPullRequest } from '../../scripts/check-pr.mjs';

const template = readFileSync(
  path.resolve(import.meta.dirname, '../../.github/pull_request_template.md'),
  'utf8',
);
const filled = template
  .replace('## Summary\n', '## Summary\n\nAdds holidays to the calendar.\n')
  .replace(
    '## How was this tested\n',
    '## How was this tested\n\nUnit tests and a manual check of December.\n',
  )
  .replace('- [ ] New feature', '- [x] New feature')
  .replace(/^- \[ \] (?=`npm run check`|I added|Visible|I did not|The change|I updated)/gm, '- [x] ');

describe('pull request template check', () => {
  it('rejects the empty template', () => {
    const problems = checkPullRequest(template);
    assert.ok(problems.includes('Write a summary of the change.'));
    assert.ok(problems.includes('Mark at least one type of change.'));
    assert.ok(problems.some((p: string) => p.startsWith('Checklist item not marked')));
  });

  it('accepts a filled-in template', () => {
    assert.deepEqual(checkPullRequest(filled), []);
  });

  it('rejects a description without the template', () => {
    const problems = checkPullRequest('Fixed some stuff');
    assert.equal(problems.filter((p: string) => p.startsWith('Missing section')).length, 4);
  });

  it('does not count template comments as content', () => {
    const problems = checkPullRequest(filled.replace('Adds holidays to the calendar.', ''));
    assert.deepEqual(problems, ['Write a summary of the change.']);
  });
});
