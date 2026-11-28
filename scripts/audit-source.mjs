import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
const staged=process.argv.includes('--staged');
const files=execFileSync('git',['ls-files','-z',...(staged?['--cached']:['--cached','--others','--exclude-standard'])],{encoding:'utf8'}).split('\0').filter(Boolean);
const failures=[];
const forbidden=/(^|\/)(?:\.env(?:\..*)?|.*\.(?:sqlite(?:-wal|-shm)?|db|jks|keystore|p12|pfx|pem|apk|aab|exe|zip))$|^(?:\.tmp|\.release-secrets|release|test-results|playwright-report)\//i;
const privatePattern=/-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----|sb_secret_[A-Za-z0-9_-]{16,}|(?:ghp_|github_pat_)[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16}/;
function inspect(name,data){
  const text=data.toString('utf8');
  if(privatePattern.test(text))failures.push(name+': private credential pattern');
  for(const match of text.matchAll(/\beyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g)){
    try{const payload=JSON.parse(Buffer.from(match[1],'base64url').toString());if(payload.role==='service_role'||payload.role==='authenticated')failures.push(name+': private/session JWT');}catch{}
  }
}
for(const file of files){
  if(file!=='.env.example'&&forbidden.test(file))failures.push(file+': private/generated artifact path');
  if(/\.(?:png|ico|webp|jar|woff2?)$/.test(file))continue;
  const bytes=staged?execFileSync('git',['show',':'+file],{maxBuffer:16*1024*1024}):await readFile(file);
  inspect(file,bytes);
}
let bundles=0;
if(process.argv.includes('--bundles')){
  const walk=async(dir)=>{for(const item of await readdir(dir,{withFileTypes:true})){const path=join(dir,item.name);if(item.isDirectory())await walk(path);else if(/\.(?:js|cjs|html|json|css)$/.test(path)){inspect(path,await readFile(path));bundles++;}}};
  await walk('apps/web/dist');await walk('apps/desktop/build');
}
console.log(JSON.stringify({sourceFiles:files.length,bundleFiles:bundles,staged,failures}));
if(failures.length)process.exit(1);
