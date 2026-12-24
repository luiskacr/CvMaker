/** The release notes name the files electron-builder actually produces. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const read = (p: string) => readFileSync(path.resolve(import.meta.dirname, '../..', p), 'utf8');
const config = read('electron-builder.yml');
const notes = read('.github/release-notes.md');
const version = JSON.parse(read('package.json')).version as string;

/** File names produced by an artifactName pattern for the given arch and extension. */
const names = (pattern: string, arch: string, ext: string) =>
  pattern.replace('${version}', version).replace('${arch}', arch).replace('${ext}', ext);
const pattern = (section: string) =>
  new RegExp(`^${section}:\\n(?:  .*\\n)*?  artifactName: (.+)$`, 'm').exec(config)?.[1] ?? '';

describe('release', () => {
  it('notes list every installer with the names electron-builder uses', () => {
    const expected = [
      names(pattern('dmg'), 'arm64', 'dmg'),
      names(pattern('dmg'), 'x64', 'dmg'),
      names(pattern('nsis'), 'x64', 'exe'),
      names(pattern('win'), 'x64', 'zip'),
    ];
    const rendered = notes.replaceAll('{{version}}', version);
    for (const file of expected) assert.ok(rendered.includes(file), `${file} missing from release notes`);
  });

  it('electron-builder never publishes by itself (the workflow does)', () => {
    assert.match(read('scripts/desktop.mjs'), /--publish never/);
  });

  it('writes the CvMaker icon into the Windows executable', () => {
    assert.match(config, /signAndEditExecutable: true/);
  });

  it('builds Mac zips next to the dmg', () => {
    assert.match(config, /target: \[dmg, zip\]/);
  });
});
