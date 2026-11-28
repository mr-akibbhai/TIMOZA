// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DesktopBridge } from "@timoza/types";
const configuredClient = vi.hoisted(() => vi.fn(() => ({ auth: {} })));
vi.mock("@timoza/sync", () => ({ configuredClient }));
afterEach(() => { delete window.timoza; history.replaceState(null, "", "/"); vi.clearAllMocks(); vi.resetModules(); });
describe("one native Auth owner", () => {
  it.each(["widget", "note", "workspace"] as const)("%s uses the initialized main account without a second Auth client", async (role) => {
    window.timoza = { role } as DesktopBridge;
    const { cloud, nativeAuxiliary } = await import("../../apps/web/src/cloud");
    expect(nativeAuxiliary).toBe(true);
    expect(cloud).toBeNull();
    expect(configuredClient).not.toHaveBeenCalled();
  });
  it("keeps dashboard Auth enabled when the Sticky widget page is reloaded", async () => {
    window.timoza = { role: "dashboard" } as DesktopBridge;
    history.replaceState(null, "", "#widget");
    const { nativeAuxiliary } = await import("../../apps/web/src/cloud");
    expect(nativeAuxiliary).toBe(false);
    expect(configuredClient).toHaveBeenCalledOnce();
  });
  it("keeps web authentication enabled independently of native route names", async () => {
    history.replaceState(null, "", "#widget");
    const { nativeAuxiliary } = await import("../../apps/web/src/cloud");
    expect(nativeAuxiliary).toBe(false);
    expect(configuredClient).toHaveBeenCalledOnce();
  });
});
