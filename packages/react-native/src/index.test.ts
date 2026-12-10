import { describe, expect, it, vi } from "vitest";
import { createTracker, createInMemoryStorageAdapter, installAppStateFlush } from "./index.js";
import type { AppStateLike } from "./app-state-flush.js";

/**
 * Regression test for a real bug — see the web package's sibling test
 * (packages/web/src/index.test.ts) for the full story. This package's
 * entry point used to call an auto-running demo unconditionally at module
 * load time, silently consuming installAppStateFlush's singleton guard
 * before a real consumer's own call ever ran. The demo now lives in
 * dev/demo.ts, run only via `npm run demo`.
 */
describe("package entry point (src/index.ts)", () => {
  it("has no side effects from being imported — a consumer's own installAppStateFlush succeeds", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const tracker = createTracker({
      endpoint: "https://example.test/events",
      tenantId: "consumer-tenant",
      platform: "react-native",
      getSessionId: () => "consumer-session",
      storage: createInMemoryStorageAdapter(),
    });

    const noopAppState: AppStateLike = { addEventListener: () => ({ remove: () => {} }) };
    const uninstall = installAppStateFlush(tracker, noopAppState);

    expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining("already installed"));

    uninstall();
    tracker.destroy();
    warnSpy.mockRestore();
  });
});
