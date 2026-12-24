#!/usr/bin/env node
// Signs a release's SHA256SUMS.txt with the ed25519 key in CVMAKER_UPDATE_KEY (a GitHub secret), writing
// SHA256SUMS.txt.sig next to it. The desktop app verifies it with desktop/update-key.pem before installing.
//   CVMAKER_UPDATE_KEY="$(cat private.pem)" node scripts/sign-release.mjs installers/SHA256SUMS.txt
import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const file = process.argv[2];
const pem = process.env.CVMAKER_UPDATE_KEY;
if (!file || !pem) {
  console.error('Usage: CVMAKER_UPDATE_KEY=<private key PEM> node scripts/sign-release.mjs <SHA256SUMS.txt>');
  process.exit(1);
}
const key = createPrivateKey(pem);
const data = readFileSync(file);
const signature = sign(null, data, key);
// The key must match the public key the app ships with, or every update would be rejected.
const shipped = readFileSync(path.resolve(import.meta.dirname, '../desktop/update-key.pem'), 'utf8');
if (!verify(null, data, createPublicKey(shipped), signature)) {
  console.error('CVMAKER_UPDATE_KEY does not match desktop/update-key.pem.');
  process.exit(1);
}
writeFileSync(`${file}.sig`, signature.toString('base64'));
console.log(`Signed ${path.basename(file)}.`);
