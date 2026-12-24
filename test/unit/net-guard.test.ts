/** Links never reach this computer or the local network (SSRF), whatever form the address takes. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkUrl } from '../../src/server/services/job-fetcher.ts';
import { assertPublicHost, isPrivateAddress } from '../../src/server/services/net-guard.ts';

describe('network guard', () => {
  it('classifies private and public IPv4', () => {
    for (const ip of [
      '127.0.0.1',
      '10.1.2.3',
      '192.168.1.1',
      '172.20.0.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
    ])
      assert.ok(isPrivateAddress(ip), ip);
    for (const ip of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '151.101.1.69'])
      assert.ok(!isPrivateAddress(ip), ip);
  });

  it('classifies IPv6, including IPv4 wrapped in IPv6', () => {
    for (const ip of [
      '::1',
      '::',
      'fe80::1',
      'fd00::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '[::ffff:c0a8:101]',
      '64:ff9b::7f00:1',
    ])
      assert.ok(isPrivateAddress(ip), ip);
    for (const ip of ['2606:4700:4700::1111', '::ffff:8.8.8.8']) assert.ok(!isPrivateAddress(ip), ip);
  });

  it('refuses links to local addresses in any spelling', () => {
    for (const url of [
      'http://127.0.0.1/',
      'http://2130706433/', // 127.0.0.1 as a number
      'http://0x7f000001/',
      'http://[::ffff:127.0.0.1]/',
      'http://[::1]:4310/api/people',
      'http://192.168.0.1/admin',
      'http://router.local/',
    ])
      assert.throws(() => checkUrl(url), /local/i, url);
    assert.equal(checkUrl('https://boards.greenhouse.io/x/jobs/1').hostname, 'boards.greenhouse.io');
  });

  it('refuses names that resolve to this computer', async () => {
    await assert.rejects(
      assertPublicHost('localhost', () => new Error('local')),
      /local/,
    );
    await assert.rejects(
      assertPublicHost('app.localhost', () => new Error('local')),
      /local/,
    );
  });
});
