import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { strToU8, unzipSync, zipSync } from 'fflate';

// Carpeta temporal: estas pruebas nunca tocan data/ real.
const tmp = mkdtempSync(path.join(os.tmpdir(), 'cvmaker-test-'));
process.env.CVMAKER_DATA = tmp;
const db = await import('../src/lib/store.ts');
const { exportZip, importZip, backupNow, listBackups } = await import('../src/lib/backup.ts');

test.after(() => rmSync(tmp, { recursive: true, force: true }));

test('exportar e importar: nunca pisa un perfil existente', async () => {
  const id = await db.createPerson('Ana');
  await db.write(db.dir(id, 'config.yml'), { name: 'Ana' });
  await db.write(db.dir(id, 'jobs', 'j1', 'job.md'), 'Vacante X');
  await db.agentToken();
  const zip = await exportZip(id),
    names = Object.keys(unzipSync(zip));
  assert.ok(
    names.includes('people/ana/jobs/j1/job.md') &&
      names.includes('cvmaker.json') &&
      !names.some((n) => n.includes('agent-token')),
  );
  const r = await importZip(zip);
  assert.deepEqual(r, [{ id: 'ana-importado', from: 'ana' }]);
  assert.equal(readFileSync(db.dir('ana-importado', 'jobs', 'j1', 'job.md'), 'utf8'), 'Vacante X');
  assert.equal(readFileSync(db.dir('ana', 'jobs', 'j1', 'job.md'), 'utf8'), 'Vacante X');
});
test('importar rechaza archivos ajenos y rutas peligrosas', async () => {
  await assert.rejects(importZip(strToU8('no zip')), /zip/);
  await assert.rejects(importZip(zipSync({ 'otro.txt': strToU8('x') })), /CvMaker/);
  await assert.rejects(
    importZip(
      zipSync({
        'cvmaker.json': strToU8('{}'),
        'people/x/../../evil.txt': strToU8('x'),
        'people/x/config.yml': strToU8('name: x'),
      }),
    ),
    /Ruta no válida/,
  );
});
test('copias: se crean y se listan', async () => {
  const name = await backupNow();
  assert.match(name, /^cvmaker-[\d-]+\.zip$/);
  assert.equal((await listBackups())[0].name, name);
});

test('calendario: el .ics es válido y escapa el texto', async () => {
  const { ics } = await import('../src/lib/calendar.ts');
  const out = ics([
    {
      id: 'i-1',
      date: '2026-12-15',
      time: '14:30',
      kind: 'interview',
      title: 'Entrevista técnica, con panel; 2 personas',
      detail: 'Tech Lead · Delta',
      jobId: 'j',
      company: 'Delta',
    },
    {
      id: 'n-1',
      date: '2026-12-20',
      time: '',
      kind: 'next',
      title: 'Esperar respuesta',
      detail: '',
      jobId: 'j',
      company: 'Delta',
    },
  ]);
  assert.ok(out.startsWith('BEGIN:VCALENDAR\r\n') && out.endsWith('END:VCALENDAR\r\n'));
  assert.ok(
    out.includes('DTSTART:20261215T143000') &&
      out.includes('DTSTART;VALUE=DATE:20261220') &&
      out.includes('DTEND;VALUE=DATE:20261221'),
  );
  assert.ok(out.includes('SUMMARY:Entrevista técnica\\, con panel\\; 2 personas'));
});
