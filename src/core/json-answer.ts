/**
 * Finds the JSON object in an AI answer. Answers pasted from a chat (ChatGPT, Claude, Gemini) often carry
 * extras around the JSON: an introduction, a ```json fence, notes after it, citation marks such as
 * ":contentReference[oaicite:0]{index=0}" added by ChatGPT's copy button, or trailing commas.
 */

/** Citation marks chat apps insert into copied text. */
const CITATIONS = [/:?contentReference\[oaicite:\d+\]\{index=\d+\}/g, /\[oaicite:\d+\]/g, /【\d+[^】]*】/g];

export type JsonAnswer =
  { ok: true; value: Record<string, unknown> } | { ok: false; reason: 'none' | 'broken' };

/** Top-level `{…}` spans of a text, skipping braces inside strings. */
function objectSpans(text: string): string[] {
  const spans: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"' && depth > 0) inString = true;
    else if (c === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (c === '}' && depth > 0) {
      depth--;
      if (depth === 0) spans.push(text.slice(start, i + 1));
    }
  }
  return spans;
}

/** Removes commas before a closing bracket, outside strings. */
function withoutTrailingCommas(json: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < json.length; i++) {
    const c = json[i];
    if (inString) {
      out += c;
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    if (c === ',') {
      const next = json.slice(i + 1).match(/^\s*([}\]])/);
      if (next) continue;
    }
    out += c;
  }
  return out;
}

const parseObject = (text: string): Record<string, unknown> | null => {
  for (const candidate of [text, withoutTrailingCommas(text)]) {
    try {
      const value = JSON.parse(candidate);
      if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    } catch {
      // Try the next form.
    }
  }
  return null;
};

/** The largest JSON object in the answer (the result, not a small example next to it). */
export function findJsonObject(raw: string): JsonAnswer {
  let text = raw.replace(/\r\n/g, '\n');
  for (const c of CITATIONS) text = text.replace(c, '');
  const fenced = [...text.matchAll(/```(?:json|JSON)?\s*\n([\s\S]*?)```/g)].map((m) => m[1]);
  const spans = [...fenced, text].flatMap(objectSpans);
  // An opening brace that never closes is a cut-off answer, not a missing one.
  if (!spans.length) return { ok: false, reason: text.includes('{') ? 'broken' : 'none' };
  const parsed = spans
    .sort((a, b) => b.length - a.length)
    .map(parseObject)
    .find((v) => v !== null);
  return parsed ? { ok: true, value: parsed } : { ok: false, reason: 'broken' };
}
