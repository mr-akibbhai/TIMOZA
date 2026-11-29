// Defense against accidentally packaging a private key as public Vite config.
export function assertPublicClientKey(key: string) {
  key = key.trim();
  if (!key) return;
  if (key.includes("sb_secret_"))
    throw Error("A private Supabase key cannot be used in a client build");
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return;
  const parts = key.split(".");
  let role: unknown;
  try {
    if (parts.length === 3 && parts.every(Boolean))
      role = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))).role;
  } catch { /* Do not echo malformed key contents. */ }
  if (role === "anon") return;
  throw Error("Only a public publishable/anon Supabase key may be used in a client build");
}

export const TIMOZA_PROJECT_URL = "https://sbgltlkcubgwfsxrdeln.supabase.co";

// Hosted Production must never silently publish an offline-only build.
// Errors name the required setting, without copying its value into build logs.
export function assertTimozaProductionConfig(url?: string, key?: string) {
  url = url?.trim();
  key = key?.trim();
  if (!url) throw Error("Production build requires VITE_SUPABASE_URL");
  if (!key) throw Error("Production build requires VITE_SUPABASE_ANON_KEY");
  assertPublicClientKey(key);
  if (url.replace(/\/$/, "") !== TIMOZA_PROJECT_URL)
    throw Error("Production cloud URL must identify the dedicated TIMOZA project");
}
