#!/usr/bin/env node
// Checks that a pull request description follows .github/pull_request_template.md.
// Used by .github/workflows/pr-template.yml; also runnable locally: node scripts/check-pr.mjs < description.md
//
// Rules: the required sections exist and are filled in (template comments do not count), at least one
// type of change is marked, and every checklist item is marked.

const REQUIRED_SECTIONS = ['Summary', 'Type of change', 'How was this tested', 'Checklist'];

/** Text of each "## Heading" section, without HTML comments. */
export function sections(body) {
  const clean = body.replace(/<!--[\s\S]*?-->/g, '').replace(/\r\n/g, '\n');
  const out = {};
  let current = null;
  for (const line of clean.split('\n')) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      current = heading[1];
      out[current] = '';
    } else if (current) {
      out[current] += `${line}\n`;
    }
  }
  return out;
}

/** Problems with a PR description; empty when it follows the template. */
export function checkPullRequest(body) {
  const problems = [];
  const s = sections(body ?? '');
  for (const name of REQUIRED_SECTIONS) {
    if (!(name in s)) problems.push(`Missing section "## ${name}". Use the pull request template.`);
  }
  if ('Summary' in s && !s.Summary.trim()) problems.push('Write a summary of the change.');
  if ('How was this tested' in s && !s['How was this tested'].trim())
    problems.push('Describe how the change was tested.');
  if ('Type of change' in s && !/^\s*-\s*\[[xX]\]/m.test(s['Type of change'])) {
    problems.push('Mark at least one type of change.');
  }
  if ('Checklist' in s) {
    const open = s.Checklist.split('\n').filter((l) => /^\s*-\s*\[\s\]/.test(l));
    for (const item of open)
      problems.push(`Checklist item not marked: ${item.replace(/^\s*-\s*\[\s\]\s*/, '')}`);
  }
  return problems;
}

// CLI: reads the description from PR_BODY or stdin.
if (import.meta.url === `file://${process.argv[1]}`) {
  let body = process.env.PR_BODY;
  if (body === undefined) {
    body = '';
    for await (const chunk of process.stdin) body += chunk;
  }
  const problems = checkPullRequest(body);
  if (problems.length) {
    console.error('The pull request description does not follow the template:\n');
    for (const p of problems) console.error(`- ${p}`);
    console.error('\nEdit the description (see .github/pull_request_template.md and CONTRIBUTING.md).');
    process.exit(1);
  }
  console.log('The pull request description follows the template.');
}
