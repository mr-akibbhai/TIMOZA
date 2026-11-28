// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { emptySnapshot } from '@timoza/core';
const bridge = vi.hoisted(() => ({ activateAccount: vi.fn(async (_input: {userId:string|null}) => ({changed:true})), publish: vi.fn(async () => {}) }));
const clearDelivered = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' }, registerPlugin: () => bridge }));
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: { getPending: async () => ({ notifications: [] }), cancel: async () => {}, removeAllDeliveredNotifications:clearDelivered, checkPermissions: async () => ({ display:'denied' }) } }));
import { useNativeSnapshot } from '../../apps/web/src/native';
describe('Android account initialization', () => {
  it('waits for Auth without clearing a retained selection, then binds only the identified account', async () => {
    const a='71663ba0-b201-469f-8be1-8addb30bc32e', b='9bab1919-28c0-4c81-8fe9-d148922b9abb';
    const hook=renderHook(({uid,ready})=>useNativeSnapshot(uid,ready,emptySnapshot(uid)),{initialProps:{uid:a,ready:false}});
    expect(bridge.activateAccount).not.toHaveBeenCalled();
    await act(async()=>hook.rerender({uid:a,ready:true}));
    await waitFor(()=>expect(bridge.publish).toHaveBeenCalledWith({userId:a,tasks:[]}));
    await act(async()=>hook.rerender({uid:b,ready:true}));
    await waitFor(()=>expect(bridge.activateAccount).toHaveBeenLastCalledWith({userId:b}));
    await waitFor(()=>expect(clearDelivered).toHaveBeenCalledTimes(2));
    expect(bridge.activateAccount.mock.calls.every(([arg])=>arg.userId!==null)).toBe(true);
    hook.unmount();
  });
});
