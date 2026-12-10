import type { EventEnvelope, StorageAdapter, TransportAdapter } from "./types.js";

const QUEUE_STORAGE_KEY = "usage_events_monitoring:pending_events";

export interface BatcherOptions {
  storage: StorageAdapter;
  transport: TransportAdapter;
  batchSize: number;
  flushIntervalMs: number;
  maxQueueSize: number;
}

/**
 * Queues envelopes, persists them to the platform storage adapter so a
 * crash/reload/app-kill doesn't lose unsent events, and flushes on size
 * threshold, timer, or an explicit call (web's sendBeacon-on-unload,
 * mobile's AppState-background hook).
 *
 * Dedupe is intentionally NOT handled here: a failed flush leaves the same
 * envelopes (same event_id) in the queue for the next retry, and the
 * ingestion pipeline's server-side dedupe (Redis SET NX, then the BigQuery
 * QUALIFY ROW_NUMBER() view) absorbs any resulting duplicate delivery. That
 * keeps the client simple and avoids a second source of truth for "have we
 * sent this event" on top of the queue itself.
 */
export class EventBatcher {
  private queue: EventEnvelope[] = [];
  private flushTimer: unknown;
  private flushing = false;
  private readonly ready: Promise<void>;

  /**
   * @param options - Storage/transport adapters and batching thresholds.
   *   Starts restoring any persisted queue immediately, and starts the
   *   periodic flush timer.
   */
  constructor(private readonly options: BatcherOptions) {
    this.ready = this.restoreQueue();
    this.flushTimer = setInterval(() => {
      void this.flush();
    }, options.flushIntervalMs);
  }

  /**
   * Loads any events persisted by a previous instance (e.g. before a
   * crash/reload/app-kill) and prepends them to the in-memory queue.
   * Failures are swallowed — a corrupt or inaccessible storage backend
   * just means starting with an empty queue rather than throwing from the
   * constructor.
   */
  private async restoreQueue(): Promise<void> {
    try {
      const raw = await this.options.storage.getItem(QUEUE_STORAGE_KEY);
      if (raw) {
        this.queue = [...(JSON.parse(raw) as EventEnvelope[]), ...this.queue];
      }
    } catch {
      // Corrupt or inaccessible storage — start empty rather than throw from
      // the constructor.
    }
  }

  /**
   * Adds an event to the queue, persists the updated queue, and triggers an
   * immediate flush once `batchSize` is reached. If the queue is over
   * `maxQueueSize`, the oldest events are dropped (with a warning) so an
   * extended offline period can't grow memory/storage unbounded.
   *
   * @param event - The envelope to queue.
   */
  enqueue(event: EventEnvelope): void {
    this.queue.push(event);
    if (this.queue.length > this.options.maxQueueSize) {
      const dropped = this.queue.length - this.options.maxQueueSize;
      this.queue.splice(0, dropped);
      console.warn(
        `usage-events-monitoring: dropped ${dropped} queued event(s), queue exceeded maxQueueSize (${this.options.maxQueueSize})`
      );
    }
    void this.persist();
    if (this.queue.length >= this.options.batchSize) {
      void this.flush();
    }
  }

  /**
   * Sends up to `batchSize` queued events via the transport. A no-op if
   * already flushing or the queue is empty. On failure, the batch is left
   * in the queue for the next trigger (timer, enqueue threshold, or another
   * explicit `flush()` call, e.g. from a platform adapter's unload/
   * background hook) to retry — same event_ids, so server-side dedupe
   * absorbs any resulting duplicate delivery.
   */
  async flush(): Promise<void> {
    await this.ready;
    if (this.flushing || this.queue.length === 0) {
      return;
    }
    this.flushing = true;
    const batch = this.queue.slice(0, this.options.batchSize);
    try {
      await this.options.transport.send(batch);
      this.queue.splice(0, batch.length);
      await this.persist();
    } catch (err) {
      console.warn("usage-events-monitoring: flush failed, will retry", err);
      // Leave the batch in the queue; the next trigger (timer, enqueue
      // threshold, or an adapter-driven flush()) retries the same envelopes.
    } finally {
      this.flushing = false;
    }
  }

  /**
   * Synchronously drains the full queue through `sender` — unlike
   * {@link flush}, this bypasses the configured `TransportAdapter`,
   * ignores `batchSize` (hands over everything at once, since there may be
   * no next chance to send the rest), and does not await `ready`: this
   * must complete before the caller returns (e.g. a `pagehide` handler, on
   * which some browsers stop running JS almost immediately), so if a
   * previous session's persisted queue hasn't finished loading yet, those
   * events are simply skipped this time — they're still in storage and get
   * restored on the next session either way.
   *
   * @param sender - Receives the full queue; return true if it was handed
   *   off successfully (the queue is cleared) or false to leave it queued.
   */
  flushSync(sender: (events: EventEnvelope[]) => boolean): void {
    if (this.queue.length === 0) {
      return;
    }
    const sent = sender(this.queue);
    if (sent) {
      this.queue = [];
      void this.persist();
    }
  }

  /**
   * Writes the current in-memory queue to storage so {@link restoreQueue}
   * can recover it later. Best-effort: a failure here only matters if the
   * process dies before the next successful flush.
   */
  private async persist(): Promise<void> {
    try {
      await this.options.storage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(this.queue));
    } catch {
      // Best-effort: losing the on-disk backup only matters if the process
      // dies before the next successful flush.
    }
  }

  /** Number of events currently queued (sent or pending-retry events are
   * not included once a flush has removed them). */
  get size(): number {
    return this.queue.length;
  }

  /** Stops the periodic flush timer. Does not flush remaining queued
   * events — call {@link flush} first if that's needed. */
  destroy(): void {
    clearInterval(this.flushTimer);
  }
}
