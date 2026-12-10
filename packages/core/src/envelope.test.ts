import { describe, expect, it } from "vitest";
import { buildEnvelope } from "./envelope.js";
import type { EventContext } from "./types.js";

describe("buildEnvelope", () => {
  it("builds an envelope from the event type, context and metadata", () => {
    const envelope = buildEnvelope(
      "channel_created",
      { target: "button" },
      { tenantId: "tenant-1", userId: "user-1", sessionId: "session-1", platform: "web" }
    );

    expect(envelope.event_type).toBe("channel_created");
    expect(envelope.tenant_id).toBe("tenant-1");
    expect(envelope.user_id).toBe("user-1");
    expect(envelope.session_id).toBe("session-1");
    expect(envelope.platform).toBe("web");
    expect(envelope.metadata).toEqual({ target: "button" });
    expect(envelope.schema_version).toBe("1");
    expect(() => new Date(envelope.client_ts).toISOString()).not.toThrow();
  });

  it("defaults metadata to an empty object", () => {
    const envelope = buildEnvelope("poll_created", undefined, {
      tenantId: "t",
      sessionId: "s",
      platform: "react-native",
    });
    expect(envelope.metadata).toEqual({});
  });

  it("generates a unique event_id per call", () => {
    const context: EventContext = { tenantId: "t", sessionId: "s", platform: "web" };
    const a = buildEnvelope("poll_created", {}, context);
    const b = buildEnvelope("poll_created", {}, context);
    expect(a.event_id).not.toBe(b.event_id);
  });
});
