import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
export async function verifyWindowsArtifact(input) {
  const installer=resolve(input), root=resolve('release');
  if(!installer.startsWith(root+sep)||!/^TIMOZA-(Setup|Portable)-\d+\.\d+\.\d+\.exe$/.test(basename(installer)))throw Error('Only a TIMOZA release artifact is accepted');
  const require=createRequire(import.meta.url), builder=createRequire(require.resolve('electron-builder/package.json'));
  const library=createRequire(builder.resolve('app-builder-lib/package.json'));
  const extractor=await library('./out/toolsets/7zip.js').getPath7za();
  const asar=library('@electron/asar');
  await mkdir('.tmp',{recursive:true}); const folder=await mkdtemp(resolve('.tmp/verified-artifact-'));
  const extract=(archive,destination)=>{
    for(const args of [['t',archive],['x',archive,`-o${destination}`,'-y']]){
      const result=spawnSync(extractor,args,{encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024});
      if(result.status!==0)throw Error(`Installer archive verification failed (${result.status})`);
    }
  };
  extract(installer,folder);
  const walk=async(dir)=>{const paths=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);paths.push(...(e.isDirectory()?await walk(p):[p]));}return paths;};
  let paths=await walk(folder), archive=paths.find(p=>p.endsWith(sep+'resources'+sep+'app.asar'));
  if(!archive){
    const inner=paths.find(p=>p.endsWith('.7z'));if(!inner)throw Error('Application payload was not found');
    const nested=join(folder,'payload');await mkdir(nested);extract(inner,nested);paths=await walk(nested);archive=paths.find(p=>p.endsWith(sep+'resources'+sep+'app.asar'));
  }
  if(!archive)throw Error('Application ASAR was not found');
  const listing=asar.listPackage(archive).map(p=>p.replaceAll('\\','/').replace(/^\//,''));
  if(listing.some(p=>/(^|\/)(\.env(?:\..*)?|.*\.(?:sqlite|db|pem|p12|jks|keystore))$/i.test(p)))throw Error('Private-data path in packaged application');
  if(listing.some(p=>p.startsWith('node_modules/')))throw Error('Unexpected unpackaged runtime dependency');
  const digest=data=>createHash('sha256').update(data).digest('hex');
  const build=resolve('apps/desktop/build'), files=await walk(build);
  const unpack=key=>asar.extractFile(archive,key.replaceAll('/',sep));
  for(const file of files){const key='build/'+relative(build,file).replaceAll('\\','/');if(digest(await readFile(file))!==digest(unpack(key)))throw Error('Embedded build file mismatch: '+key);}
  const embedded=listing.filter(p=>p.startsWith('build/')&&!asar.statFile(archive,p.replaceAll('/',sep)).files);
  if(embedded.length!==files.length)throw Error('Stale files in the embedded build');
  const provenance=JSON.parse(unpack('build/renderer/version.json').toString('utf8'));
  const executable=join(archive.slice(0,-(sep+'resources'+sep+'app.asar').length),'TIMOZA.exe');
  await readFile(executable);
  const result={installer,executable,archiveVerified:true,buildFilesMatched:files.length,privateDataPaths:0,nodeModulesPackaged:false,sha256:digest(await readFile(installer)),provenance};
  await writeFile(resolve('.tmp/'+(basename(installer).includes('Portable')?'portable':'current')+'-installer-payload.json'),JSON.stringify(result,null,2));
  return result;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(await verifyWindowsArtifact(process.argv[2])));
