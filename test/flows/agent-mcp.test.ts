/**
 * Flow: a chat app or agent connected over MCP does a task the person left for it. The real MCP server
 * (scripts/mcp.mjs) talks to the real API served on a local port, with the agent token, as in the app.
 */
import assert from 'node:assert/strict';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { after, before, describe, it } from 'node:test';
import { handleApiRequest } from '../../src/server/http/api.ts';
import { createSamplePerson, expectStatus, get, post, useTempData } from '../helpers/api.ts';
import { jobAnalysis, posting, profile } from '../helpers/fixtures.ts';

const dataDir = useTempData();

/** Serves the API handler over HTTP, as the app does, for the MCP server to call. */
function serve(): Promise<Server> {
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const url = new URL(req.url ?? '/', 'http://localhost');
    const request = new Request(url, {
      method: req.method,
      headers: req.headers as Record<string, string>,
      body: chunks.length ? Buffer.concat(chunks) : undefined,
    });
    const segments = url.pathname
      .replace(/^\/api\//, '')
      .split('/')
      .filter(Boolean)
      .map(decodeURIComponent);
    const answer = await handleApiRequest(request, segments);
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(Buffer.from(await answer.arrayBuffer()));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** A JSON-RPC client over the MCP server's stdin/stdout. */
function mcpClient(url: string) {
  const child: ChildProcessWithoutNullStreams = spawn(
    process.execPath,
    [path.resolve(import.meta.dirname, '../../scripts/mcp.mjs')],
    { env: { ...process.env, CVMAKER_URL: url, CVMAKER_DATA: dataDir } },
  );
  const waiting = new Map<number, (v: any) => void>();
  createInterface({ input: child.stdout }).on('line', (line) => {
    const msg = JSON.parse(line);
    waiting.get(msg.id)?.(msg);
  });
  let next = 1;
  const request = (method: string, params: object = {}) =>
    new Promise<any>((resolve) => {
      const id = next++;
      waiting.set(id, resolve);
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
  const callTool = async (name: string, args: object = {}) =>
    (await request('tools/call', { name, arguments: args })).result;
  return { request, callTool, close: () => child.kill() };
}

describe('chat apps and agents over MCP', async () => {
  const id = await createSamplePerson({ name: 'Mcp User' }, profile);
  const jobId = expectStatus(
    await post(`/people/${id}/jobs`, { text: posting, company: 'Zeta', title: 'Backend' }),
  ).id;
  expectStatus(await get(`/people/${id}/agent`)); // Creates the agent token, as Settings does.
  let server: Server;
  let mcp: ReturnType<typeof mcpClient>;
  before(async () => {
    server = await serve();
    mcp = mcpClient(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    await mcp.request('initialize', { protocolVersion: '2025-06-18', clientInfo: { name: 'Test chat' } });
  });
  after(() => {
    mcp.close();
    server.close();
  });

  it('offers the task tools', async () => {
    const { result } = await mcp.request('tools/list');
    const names = result.tools.map((t: { name: string }) => t.name);
    for (const tool of ['propose_job', 'list_tasks', 'get_task', 'submit_task_result']) {
      assert.ok(names.includes(tool), tool);
    }
  });

  it('lists nothing until the person leaves a task, then lists it', async () => {
    assert.match((await mcp.callTool('list_tasks')).content[0].text, /No pending tasks/);
    expectStatus(await post(`/people/${id}/jobs/${jobId}/task/job`));
    const list = await mcp.callTool('list_tasks');
    assert.equal(list.structuredContent.tasks.length, 1);
    assert.equal(list.structuredContent.tasks[0].task, 'job');
    assert.equal(list.structuredContent.tasks[0].job, jobId);
  });

  it('reads the task with its untrusted data marked and the answer schema', async () => {
    const [task] = (await mcp.callTool('list_tasks')).structuredContent.tasks;
    const text = (await mcp.callTool('get_task', { id: task.id })).content[0].text;
    assert.match(text, /<data/);
    assert.match(text, /submit_task_result/);
    assert.match(text, /"type":"object"/);
  });

  it('rejects a result with the wrong format, with a message the agent can act on', async () => {
    const [task] = (await mcp.callTool('list_tasks')).structuredContent.tasks;
    const r = await mcp.callTool('submit_task_result', { id: task.id, result: { nothing: true } });
    assert.equal(r.isError, true);
  });

  it('accepts the result; the app sees it is ready and loads it for the person', async () => {
    const [task] = (await mcp.callTool('list_tasks')).structuredContent.tasks;
    const r = await mcp.callTool('submit_task_result', { id: task.id, result: jobAnalysis });
    assert.equal(r.isError, false);
    assert.equal(expectStatus(await get(`/people/${id}/jobs/${jobId}/status/job`)).ready, true);
    const { analysis } = expectStatus(await post(`/people/${id}/jobs/${jobId}/result/job`));
    assert.equal(analysis.decision.value, 'apply');
    assert.match((await mcp.callTool('list_tasks')).content[0].text, /No pending tasks/);
  });

  it('needs the agent token, and only reaches task files', async () => {
    assert.equal((await get('/agent/tasks')).status, 401);
    const token = expectStatus(await get(`/people/${id}/agent`)).token;
    const auth = { headers: { authorization: `Bearer ${token}` } };
    const outside = Buffer.from(`${id}/../../agent-token`).toString('base64url');
    assert.equal((await get(`/agent/tasks/${outside}`, auth)).status, 404);
  });
});
