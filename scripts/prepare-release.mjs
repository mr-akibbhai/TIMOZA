import { createHash, createPrivateKey, sign, verify } from 'node:crypto';
import { readFile, writeFile, readdir, stat, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import { verifyWindowsArtifact } from './verify-windows-artifact.mjs';
const root = resolve('.'), output = join(root, 'release');
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) throw Error('A stable semantic version is required');
const filename = `TIMOZA-Setup-${version}.exe`, installer = await readFile(join(output, filename));
const verification = await verifyWindowsArtifact(join(output, filename));
if (installer.subarray(0, 2).toString() !== 'MZ') throw Error('Windows installer is not a PE executable');
const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const notes = await readFile('RELEASE_NOTES.md', 'utf8');
const manifest = { schema: 1, repository: 'mr-akibbhai/TIMOZA', version, sourceCommit, notes, filename, bytes: installer.length, sha256: createHash('sha256').update(installer).digest('hex') };
const bytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');
await mkdir(output, { recursive: true });
await writeFile(join(output, 'timoza-update.json'), bytes);
let authenticated = false;
if (process.argv.includes('--sign')) {
  if (verification.provenance.commit !== sourceCommit || verification.provenance.dirty || verification.provenance.version !== version) throw Error('Signing requires an artifact built from this clean reviewed commit');
  if (execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim()) throw Error('Signing requires a reviewed, clean commit');
  const pem = process.env.TIMOZA_RELEASE_SIGNING_KEY;
  if (!pem) throw Error('Configure the owner signing key in a protected local process or GitHub environment; never put it in source');
  const key = createPrivateKey({ key: pem, passphrase: process.env.TIMOZA_RELEASE_SIGNING_PASSWORD });
  if (key.asymmetricKeyType !== 'ed25519') throw Error('An Ed25519 release signing key is required');
  const signature = sign(null, bytes, key);
  const policy = JSON.parse(await readFile('apps/desktop/src/update-keys.json', 'utf8'));
  if (!policy.keys.some((publicKey) => verify(null, bytes, publicKey, signature))) throw Error('Release key does not match the public key pinned in this application');
  await writeFile(join(output, 'timoza-update.sig'), signature.toString('base64') + '\n'); authenticated = true;
}
const artifacts = [];
for (const name of [filename, `TIMOZA-Portable-${version}.exe`]) {
  const path = join(output, name); if (await stat(path).catch(() => null)) artifacts.push(path);
}
const android = join(output, 'android');
for (const name of await readdir(android).catch(() => [])) if (name === `TIMOZA-${version}-release.apk`) artifacts.push(join(android, name));
const checksums = [];
for (const path of artifacts) { const hash = createHash('sha256').update(await readFile(path)).digest('hex'); checksums.push(`${hash}  ${basename(path)}`); await writeFile(path + '.sha256', `${hash}  ${basename(path)}\n`); }
await writeFile(join(output, 'SHA256SUMS.txt'), checksums.join('\n') + '\n');
console.log(JSON.stringify({ version, sourceCommit, windows: filename, authenticated, releaseApkPresent: artifacts.some((p) => p.endsWith('.apk')), artifactCount: artifacts.length, published: false }));
