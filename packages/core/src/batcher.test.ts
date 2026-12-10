import { describe, expect, it } from "vitest";
import { EventBatcher } from "./batcher.js";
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

function makeEvent(id: string): EventEnvelope {
  return {
    event_id: id,
    event_type: "test_event",
    session_id: "s",
    tenant_id: "t",
    platform: "web",
    client_ts: new Date().toISOString(),
    schema_version: "1",
    metadata: {},
  };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const offlineTransport: TransportAdapter = {
  send: async () => {
    throw new Error("stay offline");
  },
};

describe("EventBatcher", () => {
  it("flushes once the queue reaches batchSize", async () => {
    const sent: EventEnvelope[][] = [];
    const batcher = new EventBatcher({
      storage: createMemoryStorage(),
      transport: { send: async (events) => void sent.push(events) },
      batchSize: 2,
      flushIntervalMs: 999_000,
      maxQueueSize: 100,
    });

    batcher.enqueue(makeEvent("1"));
    batcher.enqueue(makeEvent("2"));
    await wait(20);

    expect(sent).toHaveLength(1);
    expect(sent[0].map((e) => e.event_id)).toEqual(["1", "2"]);
    batcher.destroy();
  });

  it("flushes on the timer even below batchSize", async () => {
    const sent: EventEnvelope[][] = [];
    const batcher = new EventBatcher({
      storage: createMemoryStorage(),
      transport: { send: async (events) => void sent.push(events) },
      batchSize: 50,
      flushIntervalMs: 30,
      maxQueueSize: 100,
    });

    batcher.enqueue(makeEvent("1"));
    await wait(60);

    expect(sent).toHaveLength(1);
    batcher.destroy();
  });

  it("keeps a failed batch queued and sends it on the next flush", async () => {
    let attempts = 0;
    const sent: EventEnvelope[][] = [];
    const batcher = new EventBatcher({
      storage: createMemoryStorage(),
      transport: {
        send: async (events) => {
          attempts += 1;
          if (attempts === 1) throw new Error("network down");
          sent.push(events);
        },
      },
      batchSize: 1,
      flushIntervalMs: 999_000,
      maxQueueSize: 100,
    });

    batcher.enqueue(makeEvent("1"));
    await wait(20);
    expect(sent).toHaveLength(0);
    expect(batcher.size).toBe(1);

    await batcher.flush();
    expect(sent).toHaveLength(1);
    expect(batcher.size).toBe(0);
    batcher.destroy();
  });

  it("persists the queue to storage, and a new batcher instance picks it up", async () => {
    const storage = createMemoryStorage();
    const first = new EventBatcher({
      storage,
      transport: offlineTransport,
      batchSize: 50,
      flushIntervalMs: 999_000,
      maxQueueSize: 100,
    });
    first.enqueue(makeEvent("1"));
    await wait(20);
    first.destroy();

    const persisted = await storage.getItem("usage_events_monitoring:pending_events");
    expect(persisted).toContain("1");

    const sent: EventEnvelope[][] = [];
    const second = new EventBatcher({
      storage,
      transport: { send: async (events) => void sent.push(events) },
      batchSize: 50,
      flushIntervalMs: 999_000,
      maxQueueSize: 100,
    });
    await second.flush();
    expect(sent[0]?.map((e) => e.event_id)).toEqual(["1"]);
    second.destroy();
  });

  it("drops the oldest events once maxQueueSize is exceeded", () => {
    const batcher = new EventBatcher({
      storage: createMemoryStorage(),
      transport: offlineTransport,
      batchSize: 50,
      flushIntervalMs: 999_000,
      maxQueueSize: 2,
    });
    batcher.enqueue(makeEvent("1"));
    batcher.enqueue(makeEvent("2"));
    batcher.enqueue(makeEvent("3"));
    expect(batcher.size).toBe(2);
    batcher.destroy();
  });

  it("flushSync hands the full queue to the sender and clears it on success", () => {
    const batcher = new EventBatcher({
      storage: createMemoryStorage(),
      transport: offlineTransport,
      batchSize: 1, // flushSync should ignore this and send everything at once
      flushIntervalMs: 999_000,
      maxQueueSize: 100,
    });
    batcher.enqueue(makeEvent("1"));
    batcher.enqueue(makeEvent("2"));

    let received: EventEnvelope[] = [];
    batcher.flushSync((events) => {
      received = events;
      return true;
    });

    expect(received.map((e) => e.event_id)).toEqual(["1", "2"]);
    expect(batcher.size).toBe(0);
    batcher.destroy();
  });

  it("flushSync leaves the queue intact when the sender reports failure", () => {
    const batcher = new EventBatcher({
      storage: createMemoryStorage(),
      transport: offlineTransport,
      batchSize: 50,
      flushIntervalMs: 999_000,
      maxQueueSize: 100,
    });
    batcher.enqueue(makeEvent("1"));

    batcher.flushSync(() => false);

    expect(batcher.size).toBe(1);
    batcher.destroy();
  });

  it("flushSync is a no-op (never calls the sender) on an empty queue", () => {
    const batcher = new EventBatcher({
      storage: createMemoryStorage(),
      transport: offlineTransport,
      batchSize: 50,
      flushIntervalMs: 999_000,
      maxQueueSize: 100,
    });

    let called = false;
    batcher.flushSync(() => {
      called = true;
      return true;
    });

    expect(called).toBe(false);
    batcher.destroy();
  });
});
