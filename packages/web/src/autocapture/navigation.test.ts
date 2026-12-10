import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installNavigationCapture } from "./navigation.js";
import type { Tracker } from "@happeo/usage-events-monitoring-core";

function createMockTracker() {
  const calls: Array<{ eventType: string; metadata?: Record<string, unknown> }> = [];
  const tracker: Tracker = {
    track: (eventType, metadata) => {
      calls.push({ eventType, metadata });
    },
    flush: async () => {},
    flushSync: () => {},
    destroy: () => {},
  };
  return { tracker, calls };
}

describe("installNavigationCapture", () => {
  let startingHref: string;

  beforeEach(() => {
    startingHref = window.location.href;
  });

  afterEach(() => {
    history.replaceState({}, "", startingHref);
  });

  it("tracks the initial pageview on install", () => {
    const { tracker, calls } = createMockTracker();
    const uninstall = installNavigationCapture(tracker, "$pageview");

    expect(calls).toHaveLength(1);
    expect(calls[0].eventType).toBe("$pageview");
    expect(calls[0].metadata?.url).toBe(startingHref);

    uninstall();
  });

  it("tracks a pushState navigation to a new URL, with the prior URL as referrer", () => {
    const { tracker, calls } = createMockTracker();
    const uninstall = installNavigationCapture(tracker, "$pageview");

    history.pushState({}, "", "/next-page");

    expect(calls).toHaveLength(2);
    expect(calls[1].metadata?.url).toContain("/next-page");
    expect(calls[1].metadata?.referrer).toBe(startingHref);

    uninstall();
  });

  it("tracks a replaceState navigation to a new URL", () => {
    const { tracker, calls } = createMockTracker();
    const uninstall = installNavigationCapture(tracker, "$pageview");

    history.replaceState({}, "", "/replaced-page");

    expect(calls).toHaveLength(2);
    expect(calls[1].metadata?.url).toContain("/replaced-page");

    uninstall();
  });

  it("does not track a pushState to the same URL", () => {
    const { tracker, calls } = createMockTracker();
    const uninstall = installNavigationCapture(tracker, "$pageview");

    history.pushState({}, "", startingHref);

    expect(calls).toHaveLength(1);
    uninstall();
  });

  it("registers and unregisters a popstate listener", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const { tracker } = createMockTracker();
    const uninstall = installNavigationCapture(tracker, "$pageview");

    expect(addSpy).toHaveBeenCalledWith("popstate", expect.any(Function));
    uninstall();
    expect(removeSpy).toHaveBeenCalledWith("popstate", expect.any(Function));

    addSpy.mockRestore();
    removeSpy.mockRestore();
  });

  it("restores the original history methods on uninstall", () => {
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;
    const { tracker } = createMockTracker();
    const uninstall = installNavigationCapture(tracker, "$pageview");

    expect(history.pushState).not.toBe(originalPushState);
    expect(history.replaceState).not.toBe(originalReplaceState);
    uninstall();
    expect(history.pushState).toBe(originalPushState);
    expect(history.replaceState).toBe(originalReplaceState);
  });
});
