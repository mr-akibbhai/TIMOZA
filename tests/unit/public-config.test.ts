import { describe, it, expect } from "vitest";
import { assertPublicClientKey, assertTimozaProductionConfig, TIMOZA_PROJECT_URL } from "../../packages/sync/src/public-config";
const jwt = (role: string) => `test.${btoa(JSON.stringify({ role }))}.test`;
describe("public client build configuration", () => {
  it("accepts public publishable and legacy anon keys", () => {
    expect(() => assertPublicClientKey(" \t ")).not.toThrow();
    expect(() =>
      assertPublicClientKey("sb_publishable_test_fixture"),
    ).not.toThrow();
    expect(() => assertPublicClientKey(jwt("anon"))).not.toThrow();
  });
  it.each([
    "sb_secret_test_fixture",
    " sb_secret_test_fixture ",
    "\tsb_secret_test_fixture\n",
    '"sb_secret_test_fixture"',
    "Bearer sb_secret_test_fixture",
    "not-a-public-key",
    jwt("service_role"),
    jwt("authenticated"),
  ])("rejects private credentials before client initialization: %s", (key) => {
    expect(() => assertPublicClientKey(key)).toThrow(/private|public/);
  });
});

describe("dedicated Production cloud configuration", () => {
  it("accepts the dedicated project and normalized public publishable/anon keys", () => {
    expect(() => assertTimozaProductionConfig(` ${TIMOZA_PROJECT_URL}/ `, " sb_publishable_fixture ")).not.toThrow();
    expect(() => assertTimozaProductionConfig(TIMOZA_PROJECT_URL, jwt("anon"))).not.toThrow();
  });
  it.each([[undefined, "sb_publishable_fixture", "VITE_SUPABASE_URL"],
    [TIMOZA_PROJECT_URL, undefined, "VITE_SUPABASE_ANON_KEY"],
    [TIMOZA_PROJECT_URL, " \t ", "VITE_SUPABASE_ANON_KEY"]])(
    "rejects missing Production fields without exposing values", (url, key, setting) => {
      expect(() => assertTimozaProductionConfig(url, key)).toThrow(setting);
    });
  it.each(["https://unrelated.invalid", "http://sbgltlkcubgwfsxrdeln.supabase.co",
    `${TIMOZA_PROJECT_URL}/unapproved`, `${TIMOZA_PROJECT_URL}?secret=fixture`])(
    "rejects a different project or noncanonical project URL", url => {
      expect(() => assertTimozaProductionConfig(url, "sb_publishable_fixture")).toThrow("dedicated TIMOZA");
    });
  it.each([" sb_secret_private_fixture ", jwt("service_role"), jwt("authenticated"), "not-a-public-key"])(
    "rejects private or invalid Production keys with redacted errors", key => {
      try { assertTimozaProductionConfig(TIMOZA_PROJECT_URL, key); throw Error("Expected rejection"); }
      catch (error) { expect(String(error)).not.toContain(key); expect(String(error)).toMatch(/private|public/); }
    });
});
