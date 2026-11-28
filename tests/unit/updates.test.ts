import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { allowedUpdateUrl, newerVersion, verifiedManifest, UpdateManager } from '../../apps/desktop/src/updates';
const keys = generateKeyPairSync('ed25519');
const publicKey = keys.publicKey.export({ format: 'pem', type: 'spki' }).toString();
const value = { schema: 1, repository: 'mr-akibbhai/TIMOZA', version: '1.2.0', sourceCommit: 'a'.repeat(40), notes: 'A verified release', filename: 'TIMOZA-Setup-1.2.0.exe', bytes: 100, sha256: 'b'.repeat(64) };
const signed = (v: unknown) => { const bytes = Buffer.from(JSON.stringify(v)); return { bytes, signature: sign(null, bytes, keys.privateKey).toString('base64') }; };
afterEach(() => vi.unstubAllGlobals());
describe('signed desktop updates', () => {
  it('compares only stable semantic versions without downgrades', () => { expect(newerVersion('1.10.0','1.2.0')).toBe(true); for (const v of ['1.2.0','1.1.9','2.0.0-beta.1','01.3.0']) expect(newerVersion(v,'1.2.0')).toBe(false); });
  it('requires a pinned authenticity key and rejects modified metadata', () => { const m = signed(value); expect(verifiedManifest(m.bytes,m.signature,[publicKey])).toEqual(value); expect(() => verifiedManifest(m.bytes,m.signature,[])).toThrow('not configured'); expect(() => verifiedManifest(Buffer.from(JSON.stringify({...value, bytes: 101})),m.signature,[publicKey])).toThrow('signature'); });
  it('rejects foreign repositories, unsafe filenames and oversized assets even when signed', () => { for (const patch of [{ repository:'other/project' },{filename:'../installer.exe'},{bytes:600*1024*1024}]) { const m=signed({...value,...patch}); expect(() => verifiedManifest(m.bytes,m.signature,[publicKey])).toThrow(); } });
  it('rejects insecure endpoints, credentials, wrong repositories and unapproved redirects', () => { for(const url of ['http://github.com/mr-akibbhai/TIMOZA/releases/download/v1.2.0/a.exe','https://evil.example/a.exe','https://github.com/other/repo/releases/download/v1.2.0/a.exe','https://user:pass@github.com/mr-akibbhai/TIMOZA/releases/download/v1.2.0/a.exe']) expect(() => allowedUpdateUrl(url,true)).toThrow(); expect(allowedUpdateUrl('https://github.com/mr-akibbhai/TIMOZA/releases/download/v1.2.0/a.exe')).toContain('TIMOZA'); });
  it('blocks a redirect to another server before making the second request', async () => {
    const mock=vi.fn().mockResolvedValue(new Response(null,{status:302,headers:{location:'https://evil.example/steal'}})); vi.stubGlobal('fetch',mock);
    const manager=new UpdateManager('1.1.0','unused',[publicKey]);
    expect((await manager.check()).status).toBe('blocked'); expect(mock).toHaveBeenCalledTimes(1);
  });
  it('removes partial files after an installer hash failure and refuses installation', async () => {
    await mkdir(resolve('.tmp'),{recursive:true}); const dir=await mkdtemp(resolve('.tmp/update-failure-'));
    const m=signed({...value,bytes:3});
    vi.stubGlobal('fetch',vi.fn(async (url:string)=>url.endsWith('/latest')?new Response(JSON.stringify({tag_name:'v1.2.0'})):url.endsWith('.json')?new Response(m.bytes):url.endsWith('.sig')?new Response(m.signature):new Response('bad')));
    const manager=new UpdateManager('1.1.0',dir,[publicKey]); expect((await manager.check()).status).toBe('available');
    await expect(manager.download()).rejects.toThrow('integrity'); expect(await readdir(dir)).toEqual([]); await expect(manager.installer()).rejects.toThrow('No verified');
  });
  it('reports storage failure without offering installation', async () => {
    await mkdir(resolve('.tmp'),{recursive:true}); const dir=await mkdtemp(resolve('.tmp/update-storage-')); const file=resolve(dir,'file'); await writeFile(file,'occupied');
    const m=signed(value); vi.stubGlobal('fetch',vi.fn(async (url:string)=>url.endsWith('/latest')?new Response(JSON.stringify({tag_name:'v1.2.0'})):url.endsWith('.json')?new Response(m.bytes):new Response(m.signature)));
    const manager=new UpdateManager('1.1.0',file,[publicKey]); await manager.check(); await expect(manager.download()).rejects.toThrow(); await expect(manager.installer()).rejects.toThrow();
  });
  it('downloads signed fixture bytes and rechecks them before offering an installer', async () => {
    await mkdir(resolve('.tmp'),{recursive:true}); const dir=await mkdtemp(resolve('.tmp/update-success-')), data=Buffer.from('MZ fixture installer');
    const m=signed({...value,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});
    vi.stubGlobal('fetch',vi.fn(async (url:string)=>url.endsWith('/latest')?new Response(JSON.stringify({tag_name:'v1.2.0'})):url.endsWith('.json')?new Response(m.bytes):url.endsWith('.sig')?new Response(m.signature):new Response(data)));
    const manager=new UpdateManager('1.1.0',dir,[publicKey]); await manager.check(); expect((await manager.download()).status).toBe('downloaded');
    const installer=await manager.installer(); expect(installer.startsWith(dir)).toBe(true);
    await writeFile(installer,'changed'); await expect(manager.installer()).rejects.toThrow('changed');
  });
});
