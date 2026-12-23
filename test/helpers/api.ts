/**
 * Test client for the local API. It calls the real request handler (the same one Next.js uses),
 * against a temporary data folder, so flows are tested end to end without a browser or a server.
 *
 * Import this module before anything that reads CVMAKER_DATA.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { handleApiRequest } from '../../src/server/http/api.ts';

/** Creates a temporary data folder for this test file and removes it at the end. */
export function useTempData(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cvmaker-test-'));
  process.env.CVMAKER_DATA = dir;
  after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export type ApiResponse<T = any> = { status: number; body: T; headers: Headers };

type CallOptions = { headers?: Record<string, string> };

/** Sends a request to `/api<path>` as the app's own page would (same origin, localhost). */
export async function call<T = any>(
  method: string,
  apiPath: string,
  body?: unknown,
  options: CallOptions = {},
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = {
    host: 'localhost:4310',
    'sec-fetch-site': 'same-origin',
    ...options.headers,
  };
  const init: RequestInit = { method, headers };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    headers['content-type'] = 'application/json';
  }
  const url = new URL(`http://localhost:4310/api${apiPath}`);
  const segments = url.pathname
    .replace(/^\/api\//, '')
    .split('/')
    .filter(Boolean)
    .map(decodeURIComponent);
  const res = await handleApiRequest(new Request(url, init), segments);
  const type = res.headers.get('content-type') ?? '';
  const parsed = type.includes('json')
    ? await res.json()
    : type.startsWith('text/')
      ? await res.text()
      : new Uint8Array(await res.arrayBuffer());
  return { status: res.status, body: parsed as T, headers: res.headers };
}

export const get = <T = any>(p: string, o?: CallOptions) => call<T>('GET', p, undefined, o);
export const post = <T = any>(p: string, body?: unknown, o?: CallOptions) =>
  call<T>('POST', p, body ?? {}, o);
export const put = <T = any>(p: string, body: unknown, o?: CallOptions) => call<T>('PUT', p, body, o);
export const del = <T = any>(p: string, o?: CallOptions) => call<T>('DELETE', p, undefined, o);

/** Fails with the server's error message when the status is not the expected one. */
export function expectStatus<T>(res: ApiResponse<T>, status = 200): T {
  if (res.status !== status) {
    throw new Error(`Expected HTTP ${status}, got ${res.status}: ${JSON.stringify(res.body)}`);
  }
  return res.body;
}

/** Creates a person with the sample config and profile; returns its id. */
export async function createSamplePerson(config: Record<string, unknown>, profile: unknown): Promise<string> {
  const { id } = expectStatus(await post('/people', config));
  expectStatus(await put(`/people/${id}/profile`, { ...(profile as object), replace: true }));
  return id;
}
