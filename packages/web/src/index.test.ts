import { describe, expect, it, vi } from "vitest";
import { createTracker, createLocalStorageAdapter, installAutocapture, installBeaconFlush } from "./index.js";

/**
 * Regression test for a real bug: this package's entry point used to call
 * an auto-running demo (tracker + installAutocapture + installBeaconFlush)
 * unconditionally at module load time. That meant merely *importing*
 * anything from this package silently consumed installAutocapture's and
 * installBeaconFlush's singleton guards before a real consumer's own
 * calls ever ran — so a consuming app's autocapture/beacon-flush silently
 * never installed at all. The demo now lives in dev/demo.ts, loaded only
 * by this package's own index.html, never by src/.
 */
describe("package entry point (src/index.ts)", () => {
  it("has no side effects from being imported — a consumer's own installAutocapture succeeds", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const tracker = createTracker({
      endpoint: "https://example.test/events",
      tenantId: "consumer-tenant",
      platform: "web",
      getSessionId: () => "consumer-session",
      storage: createLocalStorageAdapter(),
    });

    const uninstallAutocapture = installAutocapture(tracker, "https://example.test/events");
    const uninstallBeacon = installBeaconFlush(tracker, "https://example.test/events");

    expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining("already installed"));

    uninstallAutocapture();
    uninstallBeacon();
    tracker.destroy();
    warnSpy.mockRestore();
  });
});
