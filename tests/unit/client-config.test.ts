import { afterEach, describe, expect, it, vi } from 'vitest';
const createClient = vi.hoisted(() => vi.fn(() => ({ configured: true })));
vi.mock('@supabase/supabase-js', () => ({ createClient }));
import { configuredClient } from '../../packages/sync/src';
afterEach(() => vi.clearAllMocks());

describe('cloud client initialization boundary', () => {
  it('normalizes public input and retains session restoration options', () => {
    configuredClient(' https://sbgltlkcubgwfsxrdeln.supabase.co/ ', ' sb_publishable_fixture ');
    expect(createClient).toHaveBeenCalledWith('https://sbgltlkcubgwfsxrdeln.supabase.co/', 'sb_publishable_fixture', {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
    });
  });
  it('rejects whitespace-wrapped private keys before the SDK receives them', () => {
    expect(() => configuredClient('https://sbgltlkcubgwfsxrdeln.supabase.co', ' sb_secret_fixture ')).toThrow('private');
    expect(createClient).not.toHaveBeenCalled();
  });
  it('retains optional offline mode without creating an incomplete client', () => {
    expect(configuredClient(' ', 'sb_publishable_fixture')).toBeNull();
    expect(configuredClient('https://sbgltlkcubgwfsxrdeln.supabase.co', ' \t ')).toBeNull();
    expect(createClient).not.toHaveBeenCalled();
  });
});
