import { configuredClient } from "@timoza/sync";
export const cloud = configuredClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
);
