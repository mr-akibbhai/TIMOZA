import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const script = resolve('scripts/check-production-env.mjs');
const url = 'https://sbgltlkcubgwfsxrdeln.supabase.co';
function check(config: string) {
  mkdirSync(resolve('.tmp'), { recursive: true });
  const dir = mkdtempSync(resolve('.tmp/production-config-'));
  writeFileSync(join(dir, '.env'), config);
  try {
    return { ok: true, output: execFileSync(process.execPath, [script], {
      cwd: dir, encoding: 'utf8', stdio: 'pipe',
      env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITE_'))),
    }) };
  } catch (error) {
    const result = error as { stdout?: Buffer; stderr?: Buffer };
    return { ok: false, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
  }
}

describe('Production build preflight in an isolated directory', () => {
  it('loads the public environment and prints readiness without key values', () => {
    const key = 'sb_publishable_build_fixture';
    const result = check(`VITE_SUPABASE_URL=${url}\nVITE_SUPABASE_ANON_KEY=${key}\n`);
    expect(result.ok).toBe(true); expect(result.output).toContain('configuration verified');
    expect(result.output).not.toContain(key);
  });
  it.each([
    [`VITE_SUPABASE_ANON_KEY=sb_publishable_build_fixture\n`, 'VITE_SUPABASE_URL'],
    [`VITE_SUPABASE_URL=${url}\n`, 'VITE_SUPABASE_ANON_KEY'],
  ])('rejects an incomplete environment before bundling', (config, setting) => {
    const result = check(config); expect(result.ok).toBe(false); expect(result.output).toContain(setting);
    expect(result.output).not.toContain('sb_publishable_build_fixture');
  });
  it('does not echo a whitespace-wrapped private credential on failure', () => {
    const key = 'sb_secret_cli_fixture';
    const result = check(`VITE_SUPABASE_URL=${url}\nVITE_SUPABASE_ANON_KEY=" ${key} "\n`);
    expect(result.ok).toBe(false); expect(result.output).toContain('private');
    expect(result.output).not.toContain(key);
  });
});
