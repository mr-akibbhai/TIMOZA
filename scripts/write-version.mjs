import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const { version } = JSON.parse(await readFile('package.json','utf8'));
let cloudConfig = { urlPresent: false, publicKeyPresent: false, projectMatches: false };
try {
  const input = JSON.parse(await readFile('apps/web/dist/cloud-config-status.json', 'utf8'));
  const fields = Object.keys(cloudConfig);
  if (fields.some(key => typeof input[key] !== 'boolean')) throw Error('Invalid readiness flags');
  cloudConfig = Object.fromEntries(fields.map(key => [key, input[key]]));
} catch (error) {
  if (error.code !== 'ENOENT') throw Error('Invalid public cloud readiness metadata');
}
const hostedCommit = process.env.VERCEL_GIT_COMMIT_SHA || null;
if (hostedCommit && !/^[a-f0-9]{40}$/.test(hostedCommit)) throw Error('Invalid source commit metadata');
const hosted = process.env.VERCEL === '1' && !!hostedCommit;
let revision = null, dirty = !hosted;
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const sameJson = (left, right) => JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
// Only tracked public-source paths and counts are exposed, never file contents,
// untracked filenames, environment values or credentials.
const sourceStatus = { vercel: process.env.VERCEL === '1', hostingCommit: !!hostedCommit, trackedChanges: [], trackedSummary: [], untrackedFiles: 0, normalizedFiles: [], configChangedKeys: [] };
try {
  revision = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:'pipe'}).trim();
  // Vercel creates untracked build metadata. Check tracked source edits there;
  // local candidates also count untracked files so uncommitted work stays visible.
  dirty = !!execFileSync('git',['status','--porcelain',...(hosted?['--untracked-files=no']:[])],{encoding:'utf8',stdio:'pipe'}).trim();
  sourceStatus.trackedChanges = execFileSync('git',['diff','HEAD','--name-only','-z'],{encoding:'utf8',stdio:'pipe'}).split('\0').filter(Boolean);
  sourceStatus.trackedSummary = execFileSync('git',['diff','HEAD','--summary'],{encoding:'utf8',stdio:'pipe'}).trim().split('\n').filter(Boolean);
  sourceStatus.untrackedFiles = execFileSync('git',['ls-files','--others','--exclude-standard','-z'],{encoding:'utf8',stdio:'pipe'}).split('\0').filter(Boolean).length;
  if (hosted && sourceStatus.trackedChanges.includes('vercel.json')) {
    const original = JSON.parse(execFileSync('git',['show','HEAD:vercel.json'],{encoding:'utf8',stdio:'pipe'}));
    const current = JSON.parse(await readFile('vercel.json','utf8'));
    sourceStatus.configChangedKeys = [...new Set([...Object.keys(original), ...Object.keys(current)])]
      .filter(key => !sameJson(original[key], current[key])).sort();
    // Accept only equivalent JSON serialization, never changed build settings,
    // file modes, another tracked edit or an uncommitted local configuration.
    if (sameJson(original, current) && sourceStatus.trackedChanges.length === 1 && !sourceStatus.trackedSummary.length) {
      sourceStatus.normalizedFiles = ['vercel.json']; dirty = false;
    }
  }
} catch { if (revision) dirty = true; /* Without .git, explicit hosting metadata is used. */ }
if (hosted && revision && revision !== hostedCommit) throw Error('Hosted commit does not match the checkout');
const commit = hosted ? hostedCommit : revision;
if (commit && !/^[a-f0-9]{40}$/.test(commit)) throw Error('Invalid source commit metadata');
await writeFile('apps/web/dist/version.json', JSON.stringify({ product:'TIMOZA', version, commit, dirty, sourceStatus, cloudConfig })+'\n');
