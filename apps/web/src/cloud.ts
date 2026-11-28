import { configuredClient } from "@timoza/sync";
export const nativeAuxiliary = !!window.timoza && window.timoza.role !== "dashboard";
// The dashboard owns Auth and sync. Auxiliary native renderers use its account
// binding, avoiding independent Auth storage locks and stale cached sessions.
export const cloud = nativeAuxiliary ? null : configuredClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
);
