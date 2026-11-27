// Defense against accidentally packaging a private key as public Vite config.
export function assertPublicClientKey(key: string) {
  if (key.startsWith("sb_secret_"))
    throw Error("A private Supabase key cannot be used in a client build");
  const payload = key.split(".")[1];
  if (!payload) return;
  let role: unknown;
  try {
    role = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))).role;
  } catch {
    return;
  }
  if (role && role !== "anon")
    throw Error(
      "Only a public publishable/anon Supabase key may be used in a client build",
    );
}
