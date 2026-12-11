/** Carried on every envelope so the same event_type rolls up across
 * platforms instead of needing a name prefix (e.g. mobile's old Pendo
 * wrapper prefixed every event name with "Mobile - "). A free string, not a
 * fixed union - there isn't one "web" app, there's several distinct ones
 * (Happeo's own prod web app, its staging deployment, Anchoris, the MCP
 * server web UI, ...), same as Pendo already tracks them as separate
 * applications. Recommended values, not enforced: "ios" / "android" for
 * mobile (React Native's own `Platform.OS` already returns exactly these -
 * the consuming app passes that straight through to `TrackerConfig.platform`,
 * this SDK doesn't import `react-native` itself - see
 * app-state-flush.ts's dependency-injection comment for why), and one
 * distinct value per web app/deployment for web (e.g. "web", "web-dev",
 * "web-anchoris" - the consuming app's own choice, this SDK has no opinion). */
export type Platform = string;

export interface EventContext {
  tenantId: string;
  userId?: string;
  sessionId: string;
  platform: Platform;
}

export interface EventEnvelope {
  event_id: string;
  /** Whatever string the caller passes to track(). The SDK has no opinion
   * on event naming/taxonomy — that's the consuming app's concern, same as
   * any other analytics SDK (Segment, Amplitude, PostHog). */
  event_type: string;
  session_id: string;
  user_id?: string;
  tenant_id: string;
  platform: Platform;
  client_ts: string;
  schema_version: string;
  metadata: Record<string, unknown>;
}

/** Async-first so both localStorage (web) and AsyncStorage (React Native) implement it directly. */
export interface StorageAdapter {
  /**
   * Reads a stored value.
   * @param key - The storage key.
   * @returns The stored string, or null if not present.
   */
  getItem(key: string): Promise<string | null>;
  /**
   * Writes a value, overwriting any existing value for the key.
   * @param key - The storage key.
   * @param value - The string to store.
   */
  setItem(key: string, value: string): Promise<void>;
  /**
   * Removes a stored value, if present.
   * @param key - The storage key.
   */
  removeItem(key: string): Promise<void>;
}

export interface TransportAdapter {
  /**
   * Sends a batch of events. Should throw/reject on failure so
   * {@link EventBatcher.flush} knows to retry rather than drop the batch.
   * @param events - The batch to send.
   */
  send(events: EventEnvelope[]): Promise<void>;
}

export interface TrackerConfig {
  endpoint: string;
  tenantId: string;
  platform: Platform;
  getSessionId: () => string;
  getUserId?: () => string | undefined;
  storage: StorageAdapter;
  transport?: TransportAdapter;
  /** Max events per batch/request. Default 20. */
  batchSize?: number;
  /** How often to flush on a timer, regardless of batch size. Default 5000ms. */
  flushIntervalMs?: number;
  /** Oldest events are dropped once the queue exceeds this, so an extended
   * offline period doesn't grow memory/storage unbounded. Default 500. */
  maxQueueSize?: number;
  schemaVersion?: string;
  /** Runs on every envelope before it's queued — standard hook in most
   * analytics SDKs (Sentry's beforeSend, Segment's source middleware).
   * Lets the integrating app redact/transform fields (e.g. strip a URL
   * path) or drop the event entirely by returning null, without the SDK
   * itself having any opinion on what should be redacted. */
  beforeSend?: (event: EventEnvelope) => EventEnvelope | null;
}

export interface Tracker {
  /**
   * Queues an event for batched delivery.
   * @param eventType - The event name; the SDK imposes no taxonomy on this.
   * @param metadata - Arbitrary event properties.
   */
  track(eventType: string, metadata?: Record<string, unknown>): void;
  /** Forces an immediate send of whatever is currently queued. */
  flush(): Promise<void>;
  /**
   * Synchronously drains the full queue through `sender`, for delivery
   * paths that can't await a Promise — e.g. a page-unload handler, where
   * an in-flight `fetch()` can be cancelled before it completes. The SDK
   * has no concept of `sendBeacon` itself (that's a web-only API); the
   * caller supplies how to send.
   *
   * @param sender - Receives every currently queued event. Return true if
   *   they were successfully handed off for delivery (clears the queue),
   *   or false to leave them queued for a later attempt.
   */
  flushSync(sender: (events: EventEnvelope[]) => boolean): void;
  /** Stops background work (the periodic flush timer). Does not flush
   * remaining queued events — call {@link Tracker.flush} first if needed. */
  destroy(): void;
}
