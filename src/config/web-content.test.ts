import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.resetModules());

describe("isWebDynamicContentEnabled", () => {
  it("pode ser desligado explicitamente (ambiente sem a M11)", async () => {
    vi.doMock("./portal", () => ({ isPortalEnabled: () => true }));
    const { isWebDynamicContentEnabled } = await import("./web-content");
    expect(isWebDynamicContentEnabled({ KILVORA_WEB_DYNAMIC_CONTENT: "false" })).toBe(false);
  });

  it("exige também o portal activo", async () => {
    vi.doMock("./portal", () => ({ isPortalEnabled: () => false }));
    const { isWebDynamicContentEnabled } = await import("./web-content");
    expect(isWebDynamicContentEnabled({ KILVORA_WEB_DYNAMIC_CONTENT: "true" })).toBe(false);
  });

  it("liga por omissão com o portal activo (C9-R aprovada)", async () => {
    vi.doMock("./portal", () => ({ isPortalEnabled: () => true }));
    const { isWebDynamicContentEnabled } = await import("./web-content");
    expect(isWebDynamicContentEnabled({})).toBe(true);
    expect(isWebDynamicContentEnabled({ KILVORA_WEB_DYNAMIC_CONTENT: "true" })).toBe(true);
  });
});
