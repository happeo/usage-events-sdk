import { describe, expect, it } from "vitest";
import { createTracker } from "./tracker.js";
import type { EventEnvelope, StorageAdapter, TransportAdapter } from "./types.js";

function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    async getItem(key) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    async setItem(key, value) {
      store.set(key, value);
    },
    async removeItem(key) {
      store.delete(key);
    },
  };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("createTracker", () => {
  it("sends whatever event_type and metadata the caller passes, no taxonomy enforced", async () => {
    const sent: EventEnvelope[][] = [];
    const tracker = createTracker({
      endpoint: "https://example.test/events",
      tenantId: "tenant-1",
      platform: "web",
      getSessionId: () => "session-1",
      storage: createMemoryStorage(),
      transport: { send: async (events) => void sent.push(events) },
      batchSize: 1,
    });

    tracker.track("literally_anything", { foo: "bar" });
    await wait(20);

    expect(sent[0]?.[0]?.event_type).toBe("literally_anything");
    expect(sent[0]?.[0]?.metadata).toEqual({ foo: "bar" });
    tracker.destroy();
  });

  it("lets beforeSend transform an event before it's queued", async () => {
    const sent: EventEnvelope[][] = [];
    const tracker = createTracker({
      endpoint: "https://example.test/events",
      tenantId: "tenant-1",
      platform: "web",
      getSessionId: () => "session-1",
      storage: createMemoryStorage(),
      transport: { send: async (events) => void sent.push(events) },
      batchSize: 1,
      beforeSend: (event) => ({ ...event, metadata: { ...event.metadata, redacted: true } }),
    });

    tracker.track("page_view", { url: "/secret" });
    await wait(20);

    expect(sent[0]?.[0]?.metadata).toEqual({ url: "/secret", redacted: true });
    tracker.destroy();
  });

  it("lets beforeSend drop an event by returning null", async () => {
    const transport: TransportAdapter = { send: async () => {} };
    let sendCalled = false;
    const tracker = createTracker({
      endpoint: "https://example.test/events",
      tenantId: "tenant-1",
      platform: "web",
      getSessionId: () => "session-1",
      storage: createMemoryStorage(),
      transport: {
        send: async (events) => {
          sendCalled = true;
          await transport.send(events);
        },
      },
      batchSize: 1,
      beforeSend: () => null,
    });

    tracker.track("should_be_dropped");
    await wait(20);

    expect(sendCalled).toBe(false);
    tracker.destroy();
  });

  it("flushSync hands queued events to a synchronous sender, bypassing the transport", async () => {
    const sent: EventEnvelope[][] = [];
    const tracker = createTracker({
      endpoint: "https://example.test/events",
      tenantId: "tenant-1",
      platform: "web",
      getSessionId: () => "session-1",
      storage: createMemoryStorage(),
      transport: { send: async (events) => void sent.push(events) },
      batchSize: 999, // high enough that the normal batch threshold never fires
    });

    tracker.track("will_be_beacon_flushed");
    let received: EventEnvelope[] = [];
    tracker.flushSync((events) => {
      received = events;
      return true;
    });

    expect(received.map((e) => e.event_type)).toEqual(["will_be_beacon_flushed"]);
    expect(sent).toHaveLength(0); // never went through the normal transport
    tracker.destroy();
  });
});
