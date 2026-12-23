#!/usr/bin/env node
// Servidor MCP de CvMaker (stdio). Solo dos herramientas: proponer una vacante y ver su estado.
// No lee perfiles ni datos personales. Requiere que CvMaker esté abierto.
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';

const root = path.resolve(import.meta.dirname, '..');
const BASE = process.env.CVMAKER_URL ?? 'http://localhost:4310';
// La clave está en la carpeta de datos: la indicada, la del proyecto o la de la app de escritorio.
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
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const TOOLS = [
  {
    name: 'proponer_vacante',
    title: 'Proponer vacante a CvMaker',
    description:
      'Envía una vacante a la bandeja de CvMaker. La persona decide si le interesa; nada se postula ni se envía. Use el texto completo del anuncio.',
    inputSchema: {
      type: 'object',
      required: ['title', 'text'],
      additionalProperties: false,
      properties: {
        title: { type: 'string', description: 'Puesto' },
        company: { type: 'string' },
        location: { type: 'string' },
        url: { type: 'string', description: 'Enlace al anuncio (http/https)' },
        text: { type: 'string', description: 'Texto completo de la vacante (mín. 80 caracteres)' },
        note: { type: 'string', description: 'Por qué podría interesarle a la persona' },
        person: { type: 'string', description: 'Id del perfil en CvMaker, si hay varios' },
      },
    },
  },
  {
    name: 'ver_propuesta',
    title: 'Ver estado de una propuesta',
    description: 'Devuelve si la persona aceptó, dejó para después o descartó una vacante propuesta.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      additionalProperties: false,
      properties: { id: { type: 'string' } },
    },
  },
];

async function call(name, args) {
  let token;
  try {
    token = readFileSync(tokenFile, 'utf8').trim();
  } catch {
    throw new Error('No hay token de agentes. Abra CvMaker → Ajustes → Conectar agentes.');
  }
  const init = { headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } };
  let res;
  try {
    res =
      name === 'proponer_vacante'
        ? await fetch(`${BASE}/api/agent/inbox`, {
            ...init,
            method: 'POST',
            body: JSON.stringify({ ...args, agent: args.agent ?? clientName }),
          })
        : await fetch(`${BASE}/api/agent/inbox/${encodeURIComponent(String(args.id ?? ''))}`, init);
  } catch {
    throw new Error(`CvMaker no está abierto en ${BASE}.`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Error ${res.status}`);
  return body;
}

let clientName = 'agente MCP';
const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);
const rl = createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
  }
  const { id, method, params = {} } = msg;
  if (id === undefined) return; // notificaciones
  try {
    if (method === 'initialize') {
      clientName = params.clientInfo?.name ?? clientName;
      const v = VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0];
      return send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: v,
          capabilities: { tools: {} },
          serverInfo: { name: 'cvmaker', version: '0.1.0' },
          instructions:
            'Proponga vacantes con proponer_vacante. La persona revisa la bandeja en CvMaker y decide. No hay herramientas para leer su perfil.',
        },
      });
    }
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    if (method === 'tools/call') {
      if (!TOOLS.some((t) => t.name === params.name))
        return send({
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Herramienta desconocida: ${params.name}` },
        });
      try {
        const r = await call(params.name, params.arguments ?? {});
        const text =
          params.name === 'proponer_vacante'
            ? `Vacante enviada a la bandeja de CvMaker (id ${r.id}).${r.duplicateOf ? ' Parece duplicada de otra ya guardada; la persona lo verá.' : ''} La persona decidirá si le interesa.`
            : `Estado: ${r.status}${r.jobId ? ` (vacante ${r.jobId})` : ''}.`;
        return send({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text }], structuredContent: r, isError: false },
        });
      } catch (e) {
        return send({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: e.message }], isError: true },
        });
      }
    }
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Método no soportado: ${method}` } });
  } catch (e) {
    send({ jsonrpc: '2.0', id, error: { code: -32603, message: e.message } });
  }
});
