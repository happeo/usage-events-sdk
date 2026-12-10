import { generateId } from "./uuid.js";
import type { EventContext, EventEnvelope } from "./types.js";

const DEFAULT_SCHEMA_VERSION = "1";

/**
 * Builds a full {@link EventEnvelope} from a raw track() call plus the
 * tracker's current context. Called once per `track()` invocation; the SDK
 * has no opinion on `eventType` beyond accepting whatever string the caller
 * passes.
 *
 * @param eventType - The event name, as passed to `track()`.
 * @param metadata - Arbitrary event properties; defaults to `{}`.
 * @param context - Tenant/session/user/platform info, supplied by the tracker.
 * @param schemaVersion - Envelope schema version to stamp on the event.
 * @returns A complete, ready-to-queue {@link EventEnvelope}.
 */
export function buildEnvelope(
  eventType: string,
  metadata: Record<string, unknown> | undefined,
  context: EventContext,
  schemaVersion: string = DEFAULT_SCHEMA_VERSION
): EventEnvelope {
  return {
    event_id: generateId(),
    event_type: eventType,
    session_id: context.sessionId,
    user_id: context.userId,
    tenant_id: context.tenantId,
    platform: context.platform,
    client_ts: new Date().toISOString(),
    schema_version: schemaVersion,
    metadata: metadata ?? {},
  };
}
