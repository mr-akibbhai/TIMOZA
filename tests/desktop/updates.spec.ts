import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { openAdvancedTools, waitForInitialDocument } from './readiness';
let app: ElectronApplication, page: Page;
test.beforeEach(async () => {
  await mkdir(resolve('.tmp'), { recursive:true }); const profile=await mkdtemp(resolve('.tmp/update-desktop-'));
  app=await electron.launch({ ...(process.env.TIMOZA_PACKAGED==='1'?{executablePath:resolve(process.env.TIMOZA_TEST_EXECUTABLE??'release/win-unpacked/TIMOZA.exe'),args:[]}:{args:[resolve('apps/desktop')]}),env:{...process.env,TIMOZA_TEST:'1',TIMOZA_TEST_DATA:profile} });
  await waitForInitialDocument(app);
  await expect.poll(()=>app.windows().some(w=>w.url().startsWith('file:')&&!w.url().includes('#'))).toBe(true);
  page=app.windows().find(w=>w.url().startsWith('file:')&&!w.url().includes('#'))!;
  await openAdvancedTools(page);
  await expect(page.getByRole('button',{name:'Create New Note',exact:true})).toBeVisible();
  expect(await app.evaluate(({app})=>app.getPath('userData'))).toBe(profile);
});
test.afterEach(async()=>{ await app?.close(); });
test('packaged update status exposes only safe metadata and blocks test installation',async()=>{
  const status=await page.evaluate(()=>window.timoza!.update('status'));
  expect(status.currentVersion).toBe(await app.evaluate(({app})=>app.getVersion())); expect(status.status).toBe('idle');
  expect(await page.evaluate(async()=>{try{await window.timoza!.update('install');return false}catch{return true}})).toBe(true);
  expect(await page.evaluate(async()=>{try{await window.timoza!.update('download');return false}catch{return true}})).toBe(true);
});
test('auxiliary windows and invalid actions cannot invoke the updater',async()=>{
  await page.evaluate(()=>window.timoza!.widget('show'));
  await expect.poll(()=>app.windows().some(w=>w.url().includes('#widget'))).toBe(true);
  const widget=app.windows().find(w=>w.url().includes('#widget'))!;
  expect(await widget.evaluate(async()=>{try{await window.timoza!.update('check');return false}catch{return true}})).toBe(true);
  expect(await page.evaluate(async()=>{try{await window.timoza!.update('unknown' as never);return false}catch{return true}})).toBe(true);
});
test('Settings checks a mocked empty stable feed without downloading or installing',async()=>{
  await app.evaluate(()=>{globalThis.fetch=async()=>new Response(null,{status:404});});
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Check for updates',exact:true}).click();
  await expect(page.getByText('No stable release has been published.',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Download verified update',exact:true})).toHaveCount(0);
});
