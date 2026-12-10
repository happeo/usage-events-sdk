import { buildEnvelope } from "./envelope.js";
import { EventBatcher } from "./batcher.js";
import { createFetchTransport } from "./transport.js";
import type { Tracker, TrackerConfig } from "./types.js";

const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_FLUSH_INTERVAL_MS = 5000;
const DEFAULT_MAX_QUEUE_SIZE = 500;

/**
 * Creates a {@link Tracker}: the SDK's main entry point. Wires together
 * envelope construction, the batching/persistence/retry queue, and a
 * transport (defaulting to `fetch`-based if none is supplied).
 *
 * @param config - Tenant/session/platform info, the storage and transport
 *   adapters, batching thresholds, and an optional `beforeSend` hook.
 * @returns A {@link Tracker} with `track()`, `flush()`, and `destroy()`.
 */
export function createTracker(config: TrackerConfig): Tracker {
  const transport = config.transport ?? createFetchTransport(config.endpoint);
  const batcher = new EventBatcher({
    storage: config.storage,
    transport,
    batchSize: config.batchSize ?? DEFAULT_BATCH_SIZE,
    flushIntervalMs: config.flushIntervalMs ?? DEFAULT_FLUSH_INTERVAL_MS,
    maxQueueSize: config.maxQueueSize ?? DEFAULT_MAX_QUEUE_SIZE,
  });

  return {
    /**
     * Builds an envelope from `eventType`/`metadata` plus the tracker's
     * current context, runs it through `beforeSend` if configured (which
     * may transform it or drop it by returning null), and queues it.
     *
     * @param eventType - The event name. The SDK has no taxonomy of its
     *   own — this is whatever string the caller passes.
     * @param metadata - Arbitrary event properties.
     */
    track(eventType, metadata) {
      const envelope = buildEnvelope(
        eventType,
        metadata,
        {
          tenantId: config.tenantId,
          userId: config.getUserId?.(),
          sessionId: config.getSessionId(),
          platform: config.platform,
        },
        config.schemaVersion
      );
      const toSend = config.beforeSend ? config.beforeSend(envelope) : envelope;
      if (toSend) {
        batcher.enqueue(toSend);
      }
    },
    /** Forces an immediate send of whatever is currently queued. */
    flush: () => batcher.flush(),
    /** Synchronously drains the queue through `sender` — see
     * {@link EventBatcher.flushSync}. */
    flushSync: (sender) => batcher.flushSync(sender),
    /** Stops the periodic flush timer. Call `flush()` first to avoid
     * losing any events still queued in memory. */
    destroy: () => batcher.destroy(),
  };
}
