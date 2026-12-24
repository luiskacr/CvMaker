/** Updates: newer versions, release notes, the right file per computer, and the trust checks. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import {
  compareVersions,
  parseChecksums,
  releaseHighlights,
  updateAssetName,
  updateInfo,
} from '../../src/core/updates.ts';
import * as updaterModule from '../../desktop/updater.mjs';

// Plain JavaScript module of the desktop app (no type declarations).
const updater: any = updaterModule;

const root = path.resolve(import.meta.dirname, '../..');

const BODY = `## Download
| System | File |
|---|---|
| Mac | \`CvMaker-0.2.0-mac-arm64.dmg\` |

## What's Changed
* Several AIs with fallback, one-click AI connections by @luiskacr in https://github.com/luiskacr/CvMaker/pull/7
* Release 0.2.0 by @luiskacr in https://github.com/luiskacr/CvMaker/pull/8
* Guided tour and **interactive manual** by @luiskacr in https://github.com/luiskacr/CvMaker/pull/6

**Full Changelog**: https://github.com/luiskacr/CvMaker/compare/v0.1.0...v0.2.0`;

describe('update checks', () => {
  it('compares versions', () => {
    assert.equal(compareVersions('0.2.0', '0.1.9'), 1);
    assert.equal(compareVersions('v1.0.0', '1.0'), 0);
    assert.equal(compareVersions('0.10.0', '0.9.0'), 1);
    assert.equal(compareVersions('1.0.0-beta', '1.0.1'), -1);
  });

  it('lists what changed, in plain words', () => {
    assert.deepEqual(releaseHighlights(BODY), [
      'Several AIs with fallback, one-click AI connections',
      'Guided tour and interactive manual',
    ]);
    assert.deepEqual(releaseHighlights('no notes'), []);
  });

  it('says whether the release is newer, ignoring drafts and pre-releases', () => {
    const release = { tag_name: 'v0.2.0', body: BODY, html_url: 'https://x', assets: [] };
    assert.equal(updateInfo('0.1.0', release).available, true);
    assert.equal(updateInfo('0.2.0', release).available, false);
    assert.equal(updateInfo('0.1.0', { ...release, prerelease: true }).available, false);
  });

  it('picks the file for each computer, the same in the app and in the server', () => {
    const cases: [string, string, boolean][] = [
      ['darwin', 'arm64', false],
      ['darwin', 'x64', false],
      ['win32', 'x64', true],
      ['win32', 'x64', false],
      ['linux', 'x64', false],
    ];
    for (const [platform, arch, installed] of cases)
      assert.equal(
        updater.assetName('0.2.0', platform, arch, installed),
        updateAssetName('0.2.0', platform, arch, installed),
      );
    assert.equal(updateAssetName('0.2.0', 'darwin', 'arm64', false), 'CvMaker-0.2.0-mac-arm64.zip');
    assert.equal(updateAssetName('0.2.0', 'win32', 'x64', true), 'CvMaker-0.2.0-windows-setup.exe');
    assert.equal(updateAssetName('0.2.0', 'win32', 'x64', false), null);
  });

  it('reads checksum lists the same way in the app and in the server', () => {
    const text = `${'a'.repeat(64)}  CvMaker-0.2.0-mac-arm64.zip\n${'B'.repeat(64)} *SHA256SUMS.txt\nnoise`;
    assert.deepEqual([...updater.parseChecksums(text)], [...parseChecksums(text)]);
    assert.equal(parseChecksums(text).get('SHA256SUMS.txt'), 'b'.repeat(64));
  });
});

describe('downloading an update (desktop app)', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cvmaker-update-'));
  const realFetch = globalThis.fetch;
  after(() => {
    globalThis.fetch = realFetch;
    rmSync(dir, { recursive: true, force: true });
  });
  const base = `https://github.com/${updater.REPO}/releases/download/v0.2.0/`;
  const installer = Buffer.from('the new app');
  const name = 'CvMaker-0.2.0-mac-arm64.zip';

  /** A fake GitHub: the latest release and its files. */
  function serve(files: Record<string, Buffer | string>, assetUrls?: Record<string, string>) {
    globalThis.fetch = (async (url: string) => {
      if (url.includes('api.github.com'))
        return Response.json({
          tag_name: 'v0.2.0',
          html_url: 'https://github.com/x/releases/tag/v0.2.0',
          assets: Object.keys(files).map((n) => ({
            name: n,
            size: 10,
            browser_download_url: assetUrls?.[n] ?? base + n,
          })),
        });
      const file = files[url.replace(base, '')];
      return file === undefined ? new Response('', { status: 404 }) : new Response(file as BodyInit);
    }) as typeof fetch;
  }
  const signed = (sums: string) => sign(null, Buffer.from(sums), privateKey).toString('base64');
  const sums = `${createHash('sha256').update(installer).digest('hex')}  ${name}\n`;
  const options = {
    current: '0.1.0',
    platform: 'darwin',
    arch: 'arm64',
    execPath: '/Applications/CvMaker.app/Contents/MacOS/CvMaker',
    dir,
    publicKeyPem,
    newer: (a: string, b: string) => compareVersions(a, b) > 0,
  };

  it('downloads and verifies a signed release', async () => {
    serve({ [name]: installer, 'SHA256SUMS.txt': sums, 'SHA256SUMS.txt.sig': signed(sums) });
    const r = await updater.downloadUpdate(options);
    assert.equal(r.version, '0.2.0');
    assert.deepEqual(readFileSync(r.file), installer);
  });

  it('refuses a release signed with another key', async () => {
    const other = generateKeyPairSync('ed25519').privateKey;
    serve({
      [name]: installer,
      'SHA256SUMS.txt': sums,
      'SHA256SUMS.txt.sig': sign(null, Buffer.from(sums), other).toString('base64'),
    });
    await assert.rejects(updater.downloadUpdate(options), /bad-signature/);
  });

  it('refuses a release without a signature', async () => {
    serve({ [name]: installer, 'SHA256SUMS.txt': sums });
    await assert.rejects(updater.downloadUpdate(options), /unsigned-release/);
  });

  it('refuses and deletes a file that does not match the signed checksum', async () => {
    serve({ [name]: Buffer.from('tampered'), 'SHA256SUMS.txt': sums, 'SHA256SUMS.txt.sig': signed(sums) });
    await assert.rejects(updater.downloadUpdate(options), /bad-checksum/);
    assert.ok(!existsSync(path.join(dir, name)));
  });

  it('only downloads from this repository', async () => {
    serve(
      { [name]: installer, 'SHA256SUMS.txt': sums, 'SHA256SUMS.txt.sig': signed(sums) },
      { 'SHA256SUMS.txt': 'https://evil.example/SHA256SUMS.txt' },
    );
    await assert.rejects(updater.downloadUpdate(options), /untrusted-url/);
  });

  it('does nothing when already up to date, and sends portable copies to the release page', async () => {
    serve({ [name]: installer, 'SHA256SUMS.txt': sums, 'SHA256SUMS.txt.sig': signed(sums) });
    await assert.rejects(updater.downloadUpdate({ ...options, current: '0.2.0' }), /up-to-date/);
    const portable = await updater.downloadUpdate({
      ...options,
      platform: 'win32',
      execPath: 'C:\\CvMaker\\CvMaker.exe',
    });
    assert.ok(portable.manual);
  });
});

describe('signing releases', () => {
  it('refuses a key that does not match the public key the app ships with', () => {
    const key = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const dir = mkdtempSync(path.join(os.tmpdir(), 'cvmaker-sign-'));
    try {
      const file = path.join(dir, 'SHA256SUMS.txt');
      writeFileSync(file, 'x');
      assert.throws(() =>
        execFileSync(process.execPath, [path.join(root, 'scripts/sign-release.mjs'), file], {
          env: { ...process.env, CVMAKER_UPDATE_KEY: key },
          stdio: 'pipe',
        }),
      );
      assert.ok(!existsSync(`${file}.sig`));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the app ships the updater and its public key, with the project version', () => {
    const builder = readFileSync(path.join(root, 'electron-builder.yml'), 'utf8');
    assert.match(builder, /update-key\.pem/);
    assert.match(builder, /updater\.mjs/);
    assert.match(readFileSync(path.join(root, 'scripts/desktop.mjs'), 'utf8'), /extraMetadata\.version=/);
    assert.match(readFileSync(path.join(root, 'desktop/update-key.pem'), 'utf8'), /BEGIN PUBLIC KEY/);
  });
});

describe('installing on macOS', { skip: process.platform !== 'darwin' }, () => {
  it('swaps CvMaker.app after the app quits, keeping nothing of the old one', async () => {
    const { spawn, execFileSync: exec } = await import('node:child_process');
    const { mkdirSync, writeFileSync: write } = await import('node:fs');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'cvmaker-install-'));
    try {
      const bundle = (where: string, marker: string) => {
        mkdirSync(path.join(where, 'Contents', 'MacOS'), { recursive: true });
        write(
          path.join(where, 'Contents', 'Info.plist'),
          '<plist><string>cr.cvmaker.desktop</string></plist>',
        );
        write(path.join(where, 'Contents', 'MacOS', 'CvMaker'), marker);
      };
      const current = path.join(dir, 'Applications', 'CvMaker.app');
      bundle(current, 'old');
      const build = path.join(dir, 'build');
      bundle(path.join(build, 'CvMaker.app'), 'new');
      const updates = path.join(dir, 'updates');
      mkdirSync(updates);
      const zip = path.join(updates, 'CvMaker-0.2.0-mac-arm64.zip');
      exec('/usr/bin/ditto', ['-c', '-k', '--keepParent', path.join(build, 'CvMaker.app'), zip]);
      // The "app" that has to quit first.
      const running = spawn('/bin/sleep', ['1']);
      const start = await updater.prepareInstall(
        { kind: 'mac', file: zip },
        path.join(current, 'Contents', 'MacOS', 'CvMaker'),
        { pid: running.pid, reopen: false },
      );
      start();
      await new Promise((r) => setTimeout(r, 3000));
      assert.equal(readFileSync(path.join(current, 'Contents', 'MacOS', 'CvMaker'), 'utf8'), 'new');
      assert.ok(!existsSync(`${current}.old`));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuses a package that is not CvMaker', async () => {
    const { execFileSync: exec } = await import('node:child_process');
    const { mkdirSync, writeFileSync: write } = await import('node:fs');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'cvmaker-install-'));
    try {
      const other = path.join(dir, 'build', 'CvMaker.app', 'Contents');
      mkdirSync(other, { recursive: true });
      write(path.join(other, 'Info.plist'), '<plist><string>com.evil.app</string></plist>');
      mkdirSync(path.join(dir, 'updates'));
      const zip = path.join(dir, 'updates', 'x.zip');
      exec('/usr/bin/ditto', ['-c', '-k', '--keepParent', path.join(dir, 'build', 'CvMaker.app'), zip]);
      mkdirSync(path.join(dir, 'Apps', 'CvMaker.app', 'Contents', 'MacOS'), { recursive: true });
      await assert.rejects(
        updater.prepareInstall(
          { kind: 'mac', file: zip },
          path.join(dir, 'Apps', 'CvMaker.app', 'Contents', 'MacOS', 'CvMaker'),
          {
            reopen: false,
          },
        ),
        /bad-package/,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
