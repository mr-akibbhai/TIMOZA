import { loadEnv } from 'vite';
import { assertTimozaProductionConfig } from '../packages/sync/src/public-config.ts';

const env = loadEnv('production', process.cwd(), 'VITE_');
assertTimozaProductionConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
console.log('TIMOZA Production cloud configuration verified; values remain redacted.');
