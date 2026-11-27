export interface EmailAction {
  tokenHash: string;
  type: "email" | "recovery";
}
export function readEmailAction(href: string): EmailAction | null {
  const url = new URL(href);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  return tokenHash &&
    tokenHash.length <= 1024 &&
    (type === "email" || type === "recovery")
    ? { tokenHash, type }
    : null;
}
export function withoutEmailAction(href: string) {
  const url = new URL(href);
  url.searchParams.delete("token_hash");
  url.searchParams.delete("type");
  return url.pathname + url.search + url.hash;
}
