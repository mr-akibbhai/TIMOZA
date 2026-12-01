// Launch only verified extracted binaries in one disposable profile. Never use
// the installed app/profile, an installer wizard or production account data.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { _electron as electron, expect } from '@playwright/test';
import { waitForInitialDocument } from '../tests/desktop/readiness.ts';
const [baselineFile, candidateFile] = process.argv.slice(2);
if (!baselineFile || !candidateFile) throw Error('Pass baseline and candidate verified-artifact metadata paths');
async function metadata(file, version) {
  const m = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(m.archiveVerified, true); assert.equal(m.provenance.version, version);
  assert.equal(createHash('sha256').update(await readFile(m.installer)).digest('hex'), m.sha256);
  assert.ok(resolve(m.executable).startsWith(resolve('.tmp/verified-artifact-')));
  return m;
}
const baseline = await metadata(baselineFile, '1.2.1'), candidate = await metadata(candidateFile, '1.3.0');
const profile = await mkdtemp(resolve('.tmp/paper-upgrade-'));
let app;
async function launch(m) {
  app = await electron.launch({ executablePath: m.executable, args: [], env: { ...process.env, TIMOZA_TEST: '1', TIMOZA_TEST_DATA: profile } });
  await waitForInitialDocument(app);
  await expect.poll(() => app.windows().some((p) => p.url().startsWith('file:') && !p.url().includes('#'))).toBe(true);
  const page = app.windows().find((p) => p.url().startsWith('file:') && !p.url().includes('#'));
  await expect(page.locator('.app-shell,.previous-tasks')).toBeVisible();
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), profile);
  assert.equal(await app.evaluate(({ app }) => app.getVersion()), m.provenance.version);
  return page;
}
try {
  let p = await launch(baseline);
  const fixture = await p.evaluate(async () => {
    const uid = (await window.timoza.currentAccount());
    const run = (c) => window.timoza.execute(uid, c);
    let s = await run({ type: 'workspace', name: 'Existing 1.2.1 note' }); const workspace = s.data.workspaces.at(-1).id;
    const input = { title: 'Legacy open task', description: 'Existing syllabus\nUnchanged second line', categoryId: null, deadline: '2027-01-01T12:00:00Z', timezone: 'Asia/Dhaka', priority: 'medium', labels: ['legacy'], reminderMinutes: [] };
    s = await run({ type: 'createTask', input, workspaceId: workspace }); const open = s.data.tasks.at(-1).id;
    s = await run({ type: 'createTask', input: { ...input, title: 'Legacy completed task' }, workspaceId: workspace }); const done = s.data.tasks.at(-1).id;
    await run({ type: 'taskAction', id: done, action: 'complete' });
    s = await run({ type: 'createTask', input: { ...input, title: 'Legacy archived task' }, workspaceId: workspace }); const archived = s.data.tasks.at(-1).id;
    await run({ type: 'taskAction', id: archived, action: 'archive' });
    s = await run({ type: 'createTask', input: { ...input, title: 'Legacy unassigned task' } }); const unassigned = s.data.tasks.at(-1).id;
    await run({ type: 'createTask', input: { ...input, title: 'Legacy recurring task' }, workspaceId: workspace,
      recurrence: { frequency: 'daily', interval: 1, start: input.deadline, end: '2027-01-03T12:00:00Z', weekdays: [], monthDay: 1, exceptions: [], timezone: input.timezone } });
    s = await run({ type: 'note', taskId: open, text: 'Existing task annotation' });
    await run({ type: 'historyVisibility', ids: [s.data.task_events[0].id], hidden: true });
    const operation = s.operations.find((o) => o.entity === 'tasks' && o.recordId === open);
    await run({ type: 'conflict', operationId: operation.id, remote: { ...operation.record, version: operation.record.version + 1, title: 'Retained remote draft' } });
    await window.timoza.workspaceWindow('open', uid, workspace);
    await window.timoza.workspacePreferences(uid, workspace, { alwaysOnTop: false });
    return { uid, workspace, open, done, archived, unassigned };
  });
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('#workspace=' + id))?.isVisible(), fixture.workspace)).toBe(true);
  const oldBounds = await app.evaluate(({ BrowserWindow }, id) => {
    const note = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('#workspace=' + id));
    note.setBounds({ x: 90, y: 100, width: 490, height: 530 }); return note.getNormalBounds();
  }, fixture.workspace);
  const before = await p.evaluate(({ uid }) => window.timoza.read(uid), fixture);
  await app.close(); app = null;
  p = await launch(candidate);
  const after = await p.evaluate(({ uid }) => window.timoza.read(uid), fixture);
  for (const field of ['data', 'operations', 'conflicts', 'hiddenHistoryIds', 'schemaVersion', 'userId']) assert.deepEqual(after[field], before[field], field + ' must survive without rewrite');
  assert.ok(after.data.recurring_series.length > 0); assert.ok(after.conflicts.length > 0); assert.ok(after.operations.length > 0);
  await expect.poll(() => app.windows().filter((p) => p.url().includes('#workspace=' + fixture.workspace)).length).toBe(1);
  let note = app.windows().find((p) => p.url().includes('#workspace=' + fixture.workspace));
  await expect(note.getByRole('button', { name: 'Task actions: Legacy open task', exact: true })).toBeVisible();
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => {
    const note = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('#workspace=' + id));
    return note?.isVisible() ? note.getNormalBounds() : null;
  }, fixture.workspace)).toEqual(oldBounds);
  assert.equal((await p.evaluate(({ uid, workspace }) => window.timoza.workspacePreferences(uid, workspace), fixture)).alwaysOnTop, false);
  for (const id of [fixture.done, fixture.archived, fixture.unassigned]) await p.evaluate(async ({ uid, id }) => window.timoza.showTask(uid, id), { uid: fixture.uid, id });
  const restored = await p.evaluate(({ uid }) => window.timoza.read(uid), fixture);
  assert.deepEqual(restored.data.tasks.map((t) => t.id), before.data.tasks.map((t) => t.id));
  assert.deepEqual(restored.data.recurring_series, before.data.recurring_series);
  assert.deepEqual(restored.operations.slice(0, before.operations.length), before.operations);
  for (const old of before.data.tasks) {
    const current = restored.data.tasks.find((t) => t.id === old.id);
    for (const field of ['title', 'description', 'deadline', 'timezone', 'seriesId', 'occurrenceKey']) assert.deepEqual(current[field], old[field]);
  }
  for (const e of before.data.task_events) assert.deepEqual(restored.data.task_events.find((item) => item.id === e.id), e);
  for (const id of [fixture.done, fixture.archived]) assert.equal(restored.data.task_cards.find((c) => c.taskId === id).workspaceId, fixture.workspace);
  const recovered = restored.data.task_cards.find((c) => c.taskId === fixture.unassigned).workspaceId; assert.ok(recovered);
  await p.evaluate(async ({ uid, id }) => { await window.timoza.showTask(uid, id); await window.timoza.showTask(uid, id); }, { uid: fixture.uid, id: fixture.unassigned });
  await expect.poll(() => app.windows().filter((p) => p.url().includes('#workspace=' + recovered)).length).toBe(1);
  const result = { baselineVersion: '1.2.1', candidateVersion: '1.3.0', isolatedProfile: profile, originalTasks: before.data.tasks.length,
    originalEvents: before.data.task_events.length, originalQueuedOperations: before.operations.length, originalConflicts: before.conflicts.length,
    exactDataBeforeRestore: true, originalIdsAndContentAfterRestore: true, recurrencePreserved: true, originalNoteRestored: true,
    unassignedTaskRecoveredWithoutClone: true, pinPreserved: true, geometryPreserved: true, duplicateWindows: false, installerWizardTested: false, result: 'passed' };
  await writeFile('.tmp/paper-upgrade-result.json', JSON.stringify(result, null, 2)); console.log(JSON.stringify(result));
} finally { if (app) await app.close(); }
