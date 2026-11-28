import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const { version } = JSON.parse(await readFile('package.json','utf8'));
let commit = process.env.VERCEL_GIT_COMMIT_SHA ?? null, dirty = false;
try {
  commit ??= execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  dirty = !!execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim();
} catch { /* Hosting providers may omit .git; their explicit commit variable is used. */ }
if (commit && !/^[a-f0-9]{40}$/.test(commit)) throw Error('Invalid source commit metadata');
await writeFile('apps/web/dist/version.json', JSON.stringify({ product:'TIMOZA', version, commit, dirty })+'\n');
