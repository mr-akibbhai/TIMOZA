import { createHash, createPublicKey, randomUUID, verify } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import policy from './update-keys.json';
export const REPOSITORY = 'mr-akibbhai/TIMOZA';
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
export function newerVersion(next: string, current: string) {
  if (!semver.test(next) || !semver.test(current)) return false;
  const a = next.split('.').map(Number), b = current.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
const manifestSchema = z.object({ schema: z.literal(1), repository: z.literal(REPOSITORY), version: z.string().regex(semver), sourceCommit: z.string().regex(/^[a-f0-9]{40}$/), notes: z.string().max(50000), filename: z.string(), bytes: z.number().int().positive().max(512 * 1024 * 1024), sha256: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
export function verifiedManifest(bytes: Uint8Array, signature: string, keys: string[]) {
  if (!keys.length) throw Error('Release authenticity key is not configured. Installation is disabled.');
  if (bytes.length > 131072 || !/^[A-Za-z0-9+/]{86}==$/.test(signature.trim()) || !keys.some((key) => {
    try { return createPublicKey(key).asymmetricKeyType === 'ed25519' && verify(null, bytes, key, Buffer.from(signature.trim(), 'base64')); } catch { return false; }
  })) throw Error('Release signature verification failed');
  const value = manifestSchema.parse(JSON.parse(Buffer.from(bytes).toString('utf8')));
  if (value.filename !== `TIMOZA-Setup-${value.version}.exe`) throw Error('Unexpected release asset');
  return value;
}
export function allowedUpdateUrl(raw: string, asset = false) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) throw Error('Untrusted update endpoint');
  const allowed = url.origin === 'https://api.github.com' && url.pathname === `/repos/${REPOSITORY}/releases/latest`
    || url.origin === 'https://github.com' && url.pathname.startsWith(`/${REPOSITORY}/releases/download/`)
    || asset && url.hostname === 'release-assets.githubusercontent.com';
  if (!allowed) throw Error('Untrusted update endpoint');
  return url.href;
}
async function request(url: string) {
  for (let i = 0; i < 5; i++) {
    const response = await fetch(allowedUpdateUrl(url, i > 0), { redirect: 'manual', signal: AbortSignal.timeout(120000), headers: { 'User-Agent': 'TIMOZA-Desktop-Updater', Accept: 'application/vnd.github+json' } });
    if (response.status >= 300 && response.status < 400) {
      const target = response.headers.get('location'); if (!target) throw Error('Invalid update redirect');
      url = new URL(target, url).href; allowedUpdateUrl(url, true); await response.body?.cancel(); continue;
    }
    return response;
  }
  throw Error('Too many update redirects');
}
async function bounded(r: Response) {
  if (!r.ok || !r.body) throw Error(`Update server returned HTTP ${r.status}`);
  const chunks: Uint8Array[] = []; let length = 0;
  for await (const part of stream(r.body)) { length += part.length; if (length > 131072) throw Error('Update metadata too large'); chunks.push(part); }
  return Buffer.concat(chunks);
}
async function* stream(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  try { while (true) { const value = await reader.read(); if (value.done) return; yield value.value; } }
  finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
async function small(url: string) { return bounded(await request(url)); }
export interface UpdateState { status: 'idle' | 'current' | 'available' | 'downloaded' | 'blocked'; currentVersion: string; version?: string; notes?: string; message: string }
export class UpdateManager {
  state: UpdateState;
  private manifest?: ReturnType<typeof verifiedManifest>;
  private downloaded?: string;
  private busy = false;
  get configured() { return this.keys.length > 0; }
  constructor(private currentVersion: string, private directory: string, private keys: string[] = policy.keys) {
    this.state = { status: 'idle', currentVersion, message: 'Check stable TIMOZA releases. Updates require your confirmation.' };
  }
  async check() {
    if (this.busy) throw Error('An update operation is already running');
    this.busy = true;
    try {
      this.manifest = undefined; this.downloaded = undefined;
      const response = await request(`https://api.github.com/repos/${REPOSITORY}/releases/latest`);
      if (response.status === 404) return this.state = { status: 'current', currentVersion: this.currentVersion, message: 'No stable release has been published.' };
      if (!response.ok) throw Error(`Update server returned HTTP ${response.status}`);
      const release = JSON.parse((await bounded(response)).toString('utf8'));
      const version = String(release.tag_name ?? '').replace(/^v/, '');
      if (release.draft || release.prerelease || !semver.test(version)) throw Error('Invalid stable release');
      if (!newerVersion(version, this.currentVersion)) return this.state = { status: 'current', currentVersion: this.currentVersion, message: 'You are using the latest stable version.' };
      const base = `https://github.com/${REPOSITORY}/releases/download/v${version}/`;
      const [bytes, signature] = await Promise.all([small(base + 'timoza-update.json'), small(base + 'timoza-update.sig')]);
      const manifest = verifiedManifest(bytes, signature.toString('utf8'), this.keys);
      if (manifest.version !== version) throw Error('Release version mismatch');
      this.manifest = manifest;
      return this.state = { status: 'available', currentVersion: this.currentVersion, version, notes: manifest.notes, message: 'Authenticity verified. Download when you are ready.' };
    } catch (e) { return this.state = { status: 'blocked', currentVersion: this.currentVersion, message: e instanceof Error ? e.message : 'Update verification failed' }; }
    finally { this.busy = false; }
  }
  async download() {
    if (this.busy || !this.manifest || this.state.status !== 'available') throw Error('Check and verify a stable release first');
    this.busy = true;
    let temporary: string | undefined;
    try {
      const m = this.manifest;
      await mkdir(this.directory, { recursive: true });
      const destination = join(this.directory, `${randomUUID()}-${m.filename}`);
      temporary = destination + '.partial';
      const response = await request(`https://github.com/${REPOSITORY}/releases/download/v${m.version}/${m.filename}`);
      if (!response.ok || !response.body) throw Error('Update download failed');
      const file = await open(temporary, 'wx', 0o600); const hash = createHash('sha256'); let bytes = 0;
      try {
        for await (const part of stream(response.body)) { bytes += part.length; if (bytes > m.bytes) throw Error('Installer size mismatch'); hash.update(part); await file.writeFile(part); }
        await file.sync();
      } finally { await file.close(); }
      if (bytes !== m.bytes || hash.digest('hex') !== m.sha256) throw Error('Installer integrity verification failed');
      await rename(temporary, destination); temporary = undefined; this.downloaded = destination;
      return this.state = { ...this.state, status: 'downloaded', message: 'Verified installer is ready. Save your work, then choose Install.' };
    } finally { if (temporary) await unlink(temporary).catch(() => {}); this.busy = false; }
  }
  async installer() {
    if (!this.downloaded || !this.manifest || this.state.status !== 'downloaded') throw Error('No verified installer is ready');
    const bytes = await readFile(this.downloaded);
    if (bytes.length !== this.manifest.bytes || createHash('sha256').update(bytes).digest('hex') !== this.manifest.sha256) throw Error('Downloaded installer changed. Check for updates again.');
    return this.downloaded;
  }
}
