import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installNetworkCapture } from "./network.js";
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

const ENDPOINT = "https://ingest.example/events";

describe("installNetworkCapture: fetch", () => {
  let originalFetch: typeof fetch;

  beforeEach(() => {
    originalFetch = window.fetch;
  });

  afterEach(() => {
    window.fetch = originalFetch;
  });

  it("tracks a successful fetch call with method/url/status/duration", async () => {
    window.fetch = vi.fn(async () => ({ status: 200, ok: true })) as unknown as typeof fetch;
    const { tracker, calls } = createMockTracker();

    const uninstall = installNetworkCapture(tracker, "$http_request", ENDPOINT);
    await window.fetch("https://api.example.com/data", { method: "GET" });
    uninstall();

    expect(calls).toHaveLength(1);
    expect(calls[0].eventType).toBe("$http_request");
    expect(calls[0].metadata).toMatchObject({
      method: "GET",
      url: "https://api.example.com/data",
      status: 200,
      ok: true,
    });
  });

  it("does not track requests to the excluded (SDK's own) endpoint", async () => {
    window.fetch = vi.fn(async () => ({ status: 202, ok: true })) as unknown as typeof fetch;
    const { tracker, calls } = createMockTracker();

    const uninstall = installNetworkCapture(tracker, "$http_request", ENDPOINT);
    await window.fetch(ENDPOINT, { method: "POST" });
    uninstall();

    expect(calls).toHaveLength(0);
  });

  it("tracks a failed fetch (network error) with status 0 and still rethrows", async () => {
    window.fetch = vi.fn(async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    const { tracker, calls } = createMockTracker();

    const uninstall = installNetworkCapture(tracker, "$http_request", ENDPOINT);
    await expect(window.fetch("https://api.example.com/data")).rejects.toThrow("network down");
    uninstall();

    expect(calls).toHaveLength(1);
    expect(calls[0].metadata).toMatchObject({ status: 0, ok: false });
  });

  it("restores the original fetch on uninstall", () => {
    const mockOriginal = vi.fn(async () => ({ status: 200, ok: true }));
    window.fetch = mockOriginal as unknown as typeof fetch;
    const { tracker } = createMockTracker();

    const uninstall = installNetworkCapture(tracker, "$http_request", ENDPOINT);
    expect(window.fetch).not.toBe(mockOriginal);
    uninstall();
    expect(window.fetch).toBe(mockOriginal);
  });
});

describe("installNetworkCapture: XMLHttpRequest", () => {
  let originalOpen: typeof XMLHttpRequest.prototype.open;
  let originalSend: typeof XMLHttpRequest.prototype.send;

  beforeEach(() => {
    originalOpen = XMLHttpRequest.prototype.open;
    originalSend = XMLHttpRequest.prototype.send;
    // Stand in for the "real" open/send so the test never touches the
    // network — send() immediately dispatches loadend, as a completed
    // request eventually would.
    XMLHttpRequest.prototype.open = function (this: XMLHttpRequest) {};
    XMLHttpRequest.prototype.send = function (this: XMLHttpRequest) {
      Object.defineProperty(this, "status", { value: 204, configurable: true });
      this.dispatchEvent(new Event("loadend"));
    };
  });

  afterEach(() => {
    XMLHttpRequest.prototype.open = originalOpen;
    XMLHttpRequest.prototype.send = originalSend;
  });

  it("tracks an XHR request via open/send/loadend", () => {
    const { tracker, calls } = createMockTracker();
    const uninstall = installNetworkCapture(tracker, "$http_request", ENDPOINT);

    const xhr = new XMLHttpRequest();
    xhr.open("PUT", "https://api.example.com/xhr-data");
    xhr.send();
    uninstall();

    expect(calls).toHaveLength(1);
    expect(calls[0].metadata).toMatchObject({
      method: "PUT",
      url: "https://api.example.com/xhr-data",
      status: 204,
      ok: true,
    });
  });

  it("does not track an XHR request to the excluded endpoint", () => {
    const { tracker, calls } = createMockTracker();
    const uninstall = installNetworkCapture(tracker, "$http_request", ENDPOINT);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", ENDPOINT);
    xhr.send();
    uninstall();

    expect(calls).toHaveLength(0);
  });
});
