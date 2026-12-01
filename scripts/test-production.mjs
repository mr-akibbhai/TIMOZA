import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const origin = 'https://timoza.vercel.app';
const expected = process.argv[2];
if (!expected || !/^[a-f0-9]{40}$/.test(expected)) throw Error('Pass the pushed commit SHA for production verification');
const response = await fetch(origin+'/version.json',{cache:'no-store'});
assert.equal(response.status,200); const version = await response.json();
assert.equal(version.commit,expected); assert.equal(version.dirty,false);
const current=JSON.parse(await readFile('package.json','utf8')); assert.equal(version.version,current.version);
assert.deepEqual(version.cloudConfig,{urlPresent:true,publicKeyPresent:true,projectMatches:true},'Production cloud build inputs are incomplete or do not identify TIMOZA; values remain redacted');
const browser=await chromium.launch(); const context=await browser.newContext(); const page=await context.newPage();
const errors=[]; page.on('pageerror',e=>errors.push(e.message));
try {
  await page.goto(origin); await page.locator('.paper-desk').waitFor();
  await page.getByRole('button',{name:'Open Previous Tasks',exact:true}).first().click();
  await page.getByRole('button',{name:'New note',exact:true}).click();
  await context.setOffline(true);
  for (const title of ['Local production smoke task', 'Second local production task']) {
    await page.getByRole('button',{name:'Open Previous Tasks',exact:true}).first().click();
    await page.getByRole('button',{name:'Add task',exact:true}).click();
    const editor=page.getByRole('dialog',{name:'Make room for what matters',exact:true});
    await editor.getByLabel('Task title',{exact:true}).fill(title);
    await editor.getByLabel('Syllabus',{exact:true}).fill('Local-only paper note fixture');
    await editor.getByLabel('Deadline',{exact:false}).fill('2027-12-31T18:00');
    await editor.getByRole('button',{name:'Create task',exact:true}).click(); await editor.waitFor({state:'hidden'});
    await page.getByRole('button',{name:'Task actions: '+title,exact:true}).waitFor();
  }
  assert.equal(await page.locator('.paper-desk-window').count(),1); assert.equal(await page.locator('.paper-task').count(),2);
  await context.setOffline(false);
  await page.reload();
  await page.getByRole('button',{name:'Task actions: Local production smoke task',exact:true}).waitFor();
  await page.getByRole('button',{name:'Open Previous Tasks',exact:true}).first().click();
  await page.getByRole('button',{name:'Sign in / register',exact:true}).click();
  await page.getByRole('dialog').last().getByRole('textbox',{name:'Email address',exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  await mkdir('.tmp/production-verification',{recursive:true});
  await page.screenshot({path:'.tmp/production-verification/auth.png',fullPage:true});
  const result={url:origin,sourceCommit:expected,version:version.version,http:200,applicationLoaded:true,multiTaskNote:true,offlineLocalTask:true,reloadPersistence:true,authForm:true,pageErrors:errors,liveAccountOrEmailTest:false,cloudTaskWrite:false};
  await writeFile('.tmp/production-verification/result.json',JSON.stringify(result,null,2)); console.log(JSON.stringify(result));
} finally { await context.close(); await browser.close(); }
