/** AI answers pasted from chat apps: the JSON must be found despite what surrounds it. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findJsonObject } from '../../src/core/json-answer.ts';

const value = (raw: string) => {
  const r = findJsonObject(raw);
  assert.ok(r.ok, `no JSON found in: ${raw}`);
  return r.value;
};

describe('finding the JSON in an AI answer', () => {
  it('plain JSON and fenced JSON with an introduction and notes', () => {
    assert.deepEqual(value('{"a":1}'), { a: 1 });
    assert.deepEqual(value('Here is the result:\n```json\n{"a": 1}\n```\nLet me know {if} you need more.'), {
      a: 1,
    });
  });

  it('ignores ChatGPT citation marks, even those with braces', () => {
    const raw =
      '{"summary": "Led a team:contentReference[oaicite:0]{index=0}"}\n:contentReference[oaicite:1]{index=1}';
    assert.deepEqual(value(raw), { summary: 'Led a team' });
  });

  it('keeps braces and quotes inside strings', () => {
    assert.deepEqual(value('{"text": "use {curly} and \\"quotes\\""}'), { text: 'use {curly} and "quotes"' });
  });

  it('accepts trailing commas', () => {
    assert.deepEqual(value('{"list": [1, 2,], "b": true,}'), { list: [1, 2], b: true });
  });

  it('prefers the result over a small example next to it', () => {
    assert.deepEqual(value('Format: {"ok": true}\n\n{"ok": true, "items": [1, 2, 3]}'), {
      ok: true,
      items: [1, 2, 3],
    });
  });

  it('says whether there was no JSON or it was broken', () => {
    assert.deepEqual(findJsonObject('No JSON here'), { ok: false, reason: 'none' });
    assert.deepEqual(findJsonObject('{"a": 1, "b": }'), { ok: false, reason: 'broken' });
    assert.deepEqual(findJsonObject('{"profile": {}'), { ok: false, reason: 'broken' });
  });
});
