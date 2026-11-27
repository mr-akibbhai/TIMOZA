import { describe, it, expect } from "vitest";
import { assertPublicClientKey } from "../../packages/sync/src/public-config";
const jwt = (role: string) => `test.${btoa(JSON.stringify({ role }))}.test`;
describe("public client build configuration", () => {
  it("accepts public publishable and legacy anon keys", () => {
    expect(() =>
      assertPublicClientKey("sb_publishable_test_fixture"),
    ).not.toThrow();
    expect(() => assertPublicClientKey(jwt("anon"))).not.toThrow();
  });
  it.each([
    "sb_secret_test_fixture",
    jwt("service_role"),
    jwt("authenticated"),
  ])("rejects private credentials before client initialization: %s", (key) => {
    expect(() => assertPublicClientKey(key)).toThrow(/private|public/);
  });
});
