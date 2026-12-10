import type { EventEnvelope, TransportAdapter } from "./types.js";

/**
 * Default {@link TransportAdapter}, used when `TrackerConfig.transport` is
 * omitted. `fetch` behaves the same on web and React Native, so unlike
 * storage/lifecycle this doesn't need a per-platform adapter.
 *
 * @param endpoint - The ingestion API URL to POST batches of events to.
 * @returns A {@link TransportAdapter} whose `send()` POSTs `{ events }` as JSON.
 */
export function createFetchTransport(endpoint: string): TransportAdapter {
  return {
    /**
     * Sends a batch of envelopes to the configured endpoint.
     *
     * @param events - The batch to send.
     * @throws If the response status is not ok (2xx).
     */
    async send(events: EventEnvelope[]): Promise<void> {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events }),
      });
      if (!response.ok) {
        throw new Error(`Ingestion API responded ${response.status}`);
      }
    },
  };
}
