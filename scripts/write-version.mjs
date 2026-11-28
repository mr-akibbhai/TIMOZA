import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const { version } = JSON.parse(await readFile('package.json','utf8'));
const hostedCommit = process.env.VERCEL_GIT_COMMIT_SHA || null;
if (hostedCommit && !/^[a-f0-9]{40}$/.test(hostedCommit)) throw Error('Invalid source commit metadata');
const hosted = process.env.VERCEL === '1' && !!hostedCommit;
let revision = null, dirty = !hosted;
try {
  revision = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:'pipe'}).trim();
  // Vercel creates untracked build metadata. Check tracked source edits there;
  // local candidates also count untracked files so uncommitted work stays visible.
  dirty = !!execFileSync('git',['status','--porcelain',...(hosted?['--untracked-files=no']:[])],{encoding:'utf8',stdio:'pipe'}).trim();
} catch { /* Hosting providers may omit .git; their explicit commit variable is used. */ }
if (hosted && revision && revision !== hostedCommit) throw Error('Hosted commit does not match the checkout');
const commit = hosted ? hostedCommit : revision;
if (commit && !/^[a-f0-9]{40}$/.test(commit)) throw Error('Invalid source commit metadata');
await writeFile('apps/web/dist/version.json', JSON.stringify({ product:'TIMOZA', version, commit, dirty })+'\n');
