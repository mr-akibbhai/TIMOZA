import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const script=resolve('scripts/write-version.mjs');
function fixture(includeConfig=false){
  mkdirSync(resolve('.tmp'),{recursive:true}); const dir=mkdtempSync(resolve('.tmp/provenance-'));
  mkdirSync(join(dir,'apps/web/dist'),{recursive:true}); writeFileSync(join(dir,'package.json'),JSON.stringify({version:'1.2.0'})); writeFileSync(join(dir,'README.md'),'fixture');
  if(includeConfig)writeFileSync(join(dir,'vercel.json'),JSON.stringify({buildCommand:'pnpm build:web',framework:'vite'}));
  const git=(args:string[])=>execFileSync('git',args,{cwd:dir,encoding:'utf8',stdio:'pipe'}).trim();
  git(['init','-q']);git(['add','package.json','README.md',...(includeConfig?['vercel.json']:[])]);git(['-c','user.name=TIMOZA Fixture','-c','user.email=fixture@timoza.invalid','commit','-qm','fixture']);
  return{dir,sha:git(['rev-parse','HEAD'])};
}
function run(dir:string,extra:Record<string,string>={}){
  execFileSync(process.execPath,[script],{cwd:dir,stdio:'pipe',env:{...process.env,VERCEL:'',VERCEL_GIT_COMMIT_SHA:'',...extra}});
  return JSON.parse(readFileSync(join(dir,'apps/web/dist/version.json'),'utf8'));
}
describe('production build provenance',()=>{
  it('reports only cloud input readiness without exposing configuration values',()=>{
    const f=fixture(), key='sb_publishable_provenance_fixture';
    writeFileSync(join(f.dir,'apps/web/dist/cloud-config-status.json'),JSON.stringify({urlPresent:true,publicKeyPresent:true,projectMatches:true,key,url:'https://sbgltlkcubgwfsxrdeln.supabase.co'}));
    const result=run(f.dir);
    expect(result.cloudConfig).toEqual({urlPresent:true,publicKeyPresent:true,projectMatches:true});
    expect(JSON.stringify(result)).not.toContain(key);
    expect(JSON.stringify(result)).not.toContain('https://sbgltlkcubgwfsxrdeln.supabase.co');
  });
  it('reports a clean local checkout accurately',()=>{const f=fixture(); expect(run(f.dir)).toMatchObject({commit:f.sha,dirty:false});});
  it('retains local dirty detection but ignores hosting-generated untracked metadata on Vercel',()=>{const f=fixture();writeFileSync(join(f.dir,'hosting-metadata.json'),'{}');expect(run(f.dir).dirty).toBe(true);expect(run(f.dir,{VERCEL:'1',VERCEL_GIT_COMMIT_SHA:f.sha})).toMatchObject({commit:f.sha,dirty:false});});
  it('still detects tracked source edits on Vercel without exposing contents or untracked paths',()=>{const f=fixture();writeFileSync(join(f.dir,'README.md'),'private fixture content');writeFileSync(join(f.dir,'private-untracked-file'),'private fixture content');const result=run(f.dir,{VERCEL:'1',VERCEL_GIT_COMMIT_SHA:f.sha});expect(result.dirty).toBe(true);expect(result.sourceStatus.trackedChanges).toEqual(['README.md']);expect(result.sourceStatus.untrackedFiles).toBe(1);expect(JSON.stringify(result)).not.toContain('private fixture content');expect(JSON.stringify(result)).not.toContain('private-untracked-file');});
  it('rejects a hosting SHA that differs from the checked-out source',()=>{const f=fixture();expect(()=>run(f.dir,{VERCEL:'1',VERCEL_GIT_COMMIT_SHA:'f'.repeat(40)})).toThrow();});
  it('accepts only equivalent hosting JSON normalization, preserving local dirty detection',()=>{
    const f=fixture(true);writeFileSync(join(f.dir,'vercel.json'),JSON.stringify({framework:'vite',buildCommand:'pnpm build:web'},null,2));
    expect(run(f.dir).dirty).toBe(true);
    expect(run(f.dir,{VERCEL:'1',VERCEL_GIT_COMMIT_SHA:f.sha})).toMatchObject({dirty:false,sourceStatus:{normalizedFiles:['vercel.json'],configChangedKeys:[]}});
  });
  it('rejects semantic hosting configuration changes and other source edits',()=>{
    const f=fixture(true);writeFileSync(join(f.dir,'vercel.json'),JSON.stringify({framework:'vite',buildCommand:'changed-command'}));
    expect(run(f.dir,{VERCEL:'1',VERCEL_GIT_COMMIT_SHA:f.sha})).toMatchObject({dirty:true,sourceStatus:{normalizedFiles:[],configChangedKeys:['buildCommand']}});
    writeFileSync(join(f.dir,'vercel.json'),JSON.stringify({framework:'vite',buildCommand:'pnpm build:web'},null,2));writeFileSync(join(f.dir,'README.md'),'changed source');
    expect(run(f.dir,{VERCEL:'1',VERCEL_GIT_COMMIT_SHA:f.sha}).dirty).toBe(true);
  });
});
