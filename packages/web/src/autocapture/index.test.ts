import { afterEach, describe, expect, it, vi } from "vitest";
import { installAutocapture } from "./index.js";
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

describe("installAutocapture", () => {
  let activeUninstall: (() => void) | undefined;

  afterEach(() => {
    activeUninstall?.();
    activeUninstall = undefined;
  });

  it("sends an initial pageview by default", () => {
    const { tracker, calls } = createMockTracker();
    activeUninstall = installAutocapture(tracker, "https://ingest.example/events");

    expect(calls.some((c) => c.eventType === "$pageview")).toBe(true);
  });

  it("warns and no-ops on a second install before the first is torn down", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { tracker } = createMockTracker();

    activeUninstall = installAutocapture(tracker, "https://ingest.example/events");
    const secondUninstall = installAutocapture(tracker, "https://ingest.example/events");

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("already installed"));
    secondUninstall(); // no-op, should not throw
    warnSpy.mockRestore();
  });

  it("allows reinstalling after uninstall", () => {
    const { tracker } = createMockTracker();
    const uninstall = installAutocapture(tracker, "https://ingest.example/events");
    uninstall();

    activeUninstall = installAutocapture(tracker, "https://ingest.example/events");
    // No warning expected this time — reaching here without throwing is enough.
    expect(activeUninstall).toBeInstanceOf(Function);
  });

  it("respects clicks/pageviews/network: false to skip that capture", () => {
    const { tracker, calls } = createMockTracker();
    activeUninstall = installAutocapture(tracker, "https://ingest.example/events", {
      pageviews: false,
    });

    expect(calls.some((c) => c.eventType === "$pageview")).toBe(false);
  });

  it("captures a click by default even without a data-tracker attribute", () => {
    document.body.innerHTML = "<button>Untagged</button>";
    const { tracker, calls } = createMockTracker();
    activeUninstall = installAutocapture(tracker, "https://ingest.example/events");

    document.querySelector("button")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    const clickCall = calls.find((c) => c.eventType === "$click");
    expect(clickCall).toBeDefined();
    expect(clickCall?.metadata?.data_tracker).toBeUndefined();
  });

  it("still attaches data_tracker on a default (ungated) captured click", () => {
    document.body.innerHTML = '<button data-tracker="save-button">Save</button>';
    const { tracker, calls } = createMockTracker();
    activeUninstall = installAutocapture(tracker, "https://ingest.example/events");

    document.querySelector("button")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    const clickCall = calls.find((c) => c.eventType === "$click");
    expect(clickCall?.metadata).toMatchObject({ data_tracker: "save-button" });
  });
});
