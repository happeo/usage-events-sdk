import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installBeaconFlush } from "./beacon-flush.js";
import type { EventEnvelope, Tracker } from "@happeo/usage-events-monitoring-core";

const SAMPLE_EVENTS: EventEnvelope[] = [
  {
    event_id: "1",
    event_type: "sample",
    session_id: "s",
    tenant_id: "t",
    platform: "web",
    client_ts: new Date().toISOString(),
    schema_version: "1",
    metadata: {},
  },
];

function createMockTracker(events: EventEnvelope[]) {
  let flushSyncCalls = 0;
  const tracker: Tracker = {
    track: () => {},
    flush: async () => {},
    flushSync: (sender) => {
      flushSyncCalls += 1;
      sender(events);
    },
    destroy: () => {},
  };
  return { tracker, getFlushSyncCalls: () => flushSyncCalls };
}

function setVisibility(state: "visible" | "hidden"): void {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
}

const ENDPOINT = "https://ingest.example/events";

describe("installBeaconFlush", () => {
  let sendBeaconMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sendBeaconMock = vi.fn(() => true);
    Object.defineProperty(navigator, "sendBeacon", { value: sendBeaconMock, configurable: true });
    setVisibility("visible");
  });

  afterEach(() => {
    setVisibility("visible");
  });

  it("flushes via sendBeacon when the page becomes hidden", () => {
    const { tracker, getFlushSyncCalls } = createMockTracker(SAMPLE_EVENTS);
    const uninstall = installBeaconFlush(tracker, ENDPOINT);

    setVisibility("hidden");
    document.dispatchEvent(new Event("visibilitychange"));

    expect(getFlushSyncCalls()).toBe(1);
    expect(sendBeaconMock).toHaveBeenCalledTimes(1);
    expect(sendBeaconMock.mock.calls[0]?.[0]).toBe(ENDPOINT);
    expect(sendBeaconMock.mock.calls[0]?.[1]).toBeInstanceOf(Blob);

    uninstall();
  });

  it("does not flush on visibilitychange while still visible", () => {
    const { tracker, getFlushSyncCalls } = createMockTracker(SAMPLE_EVENTS);
    const uninstall = installBeaconFlush(tracker, ENDPOINT);

    document.dispatchEvent(new Event("visibilitychange"));

    expect(getFlushSyncCalls()).toBe(0);
    uninstall();
  });

  it("flushes via sendBeacon on pagehide regardless of visibility state", () => {
    const { tracker, getFlushSyncCalls } = createMockTracker(SAMPLE_EVENTS);
    const uninstall = installBeaconFlush(tracker, ENDPOINT);

    window.dispatchEvent(new Event("pagehide"));

    expect(getFlushSyncCalls()).toBe(1);
    expect(sendBeaconMock).toHaveBeenCalledTimes(1);
    uninstall();
  });

  it("sends the queued events as JSON in the beacon payload", async () => {
    const { tracker } = createMockTracker(SAMPLE_EVENTS);
    const uninstall = installBeaconFlush(tracker, ENDPOINT);

    window.dispatchEvent(new Event("pagehide"));

    const blob = sendBeaconMock.mock.calls[0]?.[1] as Blob;
    const text = await blob.text();
    expect(JSON.parse(text)).toEqual({ events: SAMPLE_EVENTS });

    uninstall();
  });

  it("does not call sendBeacon when there are no queued events", () => {
    const { tracker } = createMockTracker([]);
    const uninstall = installBeaconFlush(tracker, ENDPOINT);

    window.dispatchEvent(new Event("pagehide"));

    expect(sendBeaconMock).not.toHaveBeenCalled();
    uninstall();
  });

  it("warns and no-ops on a second install before the first is torn down", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { tracker } = createMockTracker(SAMPLE_EVENTS);

    const uninstall = installBeaconFlush(tracker, ENDPOINT);
    const secondUninstall = installBeaconFlush(tracker, ENDPOINT);

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("already installed"));
    secondUninstall(); // no-op, should not throw
    uninstall();
    warnSpy.mockRestore();
  });

  it("removes both listeners on uninstall", () => {
    const addSpy = vi.spyOn(document, "addEventListener");
    const removeDocSpy = vi.spyOn(document, "removeEventListener");
    const addWinSpy = vi.spyOn(window, "addEventListener");
    const removeWinSpy = vi.spyOn(window, "removeEventListener");
    const { tracker } = createMockTracker(SAMPLE_EVENTS);

    const uninstall = installBeaconFlush(tracker, ENDPOINT);
    expect(addSpy).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    expect(addWinSpy).toHaveBeenCalledWith("pagehide", expect.any(Function));

    uninstall();
    expect(removeDocSpy).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    expect(removeWinSpy).toHaveBeenCalledWith("pagehide", expect.any(Function));

    addSpy.mockRestore();
    removeDocSpy.mockRestore();
    addWinSpy.mockRestore();
    removeWinSpy.mockRestore();
  });
});
