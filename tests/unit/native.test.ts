import { describe, expect, it } from 'vitest';
import { emptySnapshot, applyCommand } from '@timoza/core';
import { nativeTaskSnapshot, notificationId } from '../../apps/web/src/native';
const uid = '71663ba0-b201-469f-8be1-8addb30bc32e';
describe('native Android projection', () => {
  it('projects only active task IDs/titles/deadlines and excludes credentials and private descriptions', () => {
    let s = emptySnapshot(uid);
    s = applyCommand(s, { type: 'createTask', input: { title: 'Visible', description: 'Private description', deadline: '2027-01-01T00:00:00Z', timezone: 'Asia/Dhaka', categoryId: null, priority: 'medium', labels: [], reminderMinutes: [] } });
    expect(nativeTaskSnapshot(s)).toEqual([{ id: s.data.tasks[0].id, title: 'Visible', deadline: Date.parse('2027-01-01T00:00:00Z') }]);
    s = applyCommand(s, { type: 'taskAction', id: s.data.tasks[0].id, action: 'complete' });
    expect(nativeTaskSnapshot(s)).toEqual([]);
  });
  it('uses stable positive Android notification IDs', () => { expect(notificationId(uid)).toBe(notificationId(uid)); expect(notificationId(uid)).toBeGreaterThan(0); expect(notificationId(uid)).toBeLessThan(2147483648); });
});
