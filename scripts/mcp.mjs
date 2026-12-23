#!/usr/bin/env node
// CvMaker MCP server (stdio). Only two tools: propose a job and check its status.
// It never reads profiles or personal data. CvMaker must be open.
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';

const root = path.resolve(import.meta.dirname, '..');
const BASE = process.env.CVMAKER_URL ?? 'http://localhost:4310';
// The token is in the data folder: CVMAKER_DATA, the project's data/, or the desktop app's data folder.
const appData =
  process.platform === 'darwin'
    ? path.join(os.homedir(), 'Library', 'Application Support', 'CvMaker')
    : process.platform === 'win32'
      ? path.join(process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'), 'CvMaker')
      : path.join(process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), '.config'), 'CvMaker');
const tokenFile =
  [process.env.CVMAKER_DATA, path.join(root, 'data'), path.join(appData, 'data')]
    .filter(Boolean)
    .map((d) => path.join(d, 'agent-token'))
    .find((f) => existsSync(f)) ?? path.join(root, 'data', 'agent-token');
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const TOOLS = [
  {
    name: 'propose_job',
    title: 'Propose a job to CvMaker',
    description:
      "Sends a job posting to the CvMaker inbox. The person decides whether it interests them; nothing is applied for or sent. Use the posting's full text.",
    inputSchema: {
      type: 'object',
      required: ['title', 'text'],
      additionalProperties: false,
      properties: {
        title: { type: 'string', description: 'Job title' },
        company: { type: 'string' },
        location: { type: 'string' },
        url: { type: 'string', description: 'Link to the posting (http/https)' },
        text: { type: 'string', description: 'Full text of the posting (at least 80 characters)' },
        note: { type: 'string', description: 'Why it might interest the person' },
        person: { type: 'string', description: 'CvMaker profile id, if there are several' },
      },
    },
  },
  {
    name: 'proposal_status',
    title: 'Check a proposal',
    description: 'Returns whether the person accepted, postponed or dismissed a proposed job.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      additionalProperties: false,
      properties: { id: { type: 'string' } },
    },
  },
];
/** Names used before the English rename, kept so existing agent configurations keep working. */
const ALIASES = { proponer_vacante: 'propose_job', ver_propuesta: 'proposal_status' };

let clientName = 'MCP agent';

async function callTool(name, args) {
  let token;
  try {
    token = readFileSync(tokenFile, 'utf8').trim();
  } catch {
    throw new Error('No agent token. Open CvMaker → Settings → Connect agents.');
  }
  const init = { headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } };
  let res;
  try {
    res =
      name === 'propose_job'
        ? await fetch(`${BASE}/api/agent/inbox`, {
            ...init,
            method: 'POST',
            body: JSON.stringify({ ...args, agent: args.agent ?? clientName }),
          })
        : await fetch(`${BASE}/api/agent/inbox/${encodeURIComponent(String(args.id ?? ''))}`, init);
  } catch {
    throw new Error(`CvMaker is not open at ${BASE}.`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Error ${res.status}`);
  return body;
}

const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);
const reply = (id, result) => send({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } });

createInterface({ input: process.stdin }).on('line', async (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return fail(null, -32700, 'Parse error');
  }
  const { id, method, params = {} } = msg;
  if (id === undefined) return; // Notifications need no answer.
  try {
    if (method === 'initialize') {
      clientName = params.clientInfo?.name ?? clientName;
      const version = PROTOCOL_VERSIONS.includes(params.protocolVersion)
        ? params.protocolVersion
        : PROTOCOL_VERSIONS[0];
      return reply(id, {
        protocolVersion: version,
        capabilities: { tools: {} },
        serverInfo: { name: 'cvmaker', version: '0.1.0' },
        instructions:
          'Propose jobs with propose_job. The person reviews the CvMaker inbox and decides. There are no tools to read their profile.',
      });
    }
    if (method === 'ping') return reply(id, {});
    if (method === 'tools/list') return reply(id, { tools: TOOLS });
    if (method === 'tools/call') {
      const name = ALIASES[params.name] ?? params.name;
      if (!TOOLS.some((t) => t.name === name)) return fail(id, -32602, `Unknown tool: ${params.name}`);
      try {
        const r = await callTool(name, params.arguments ?? {});
        const text =
          name === 'propose_job'
            ? `Job sent to the CvMaker inbox (id ${r.id}).${r.duplicateOf ? ' It looks like a duplicate of one already saved; the person will see that.' : ''} The person will decide whether it interests them.`
            : `Status: ${r.status}${r.jobId ? ` (job ${r.jobId})` : ''}.`;
        return reply(id, { content: [{ type: 'text', text }], structuredContent: r, isError: false });
      } catch (e) {
        return reply(id, { content: [{ type: 'text', text: e.message }], isError: true });
      }
    }
    fail(id, -32601, `Method not supported: ${method}`);
  } catch (e) {
    fail(id, -32603, e.message);
  }
});
