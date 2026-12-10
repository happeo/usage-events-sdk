import type { Tracker } from "@happeo/usage-events-monitoring-core";

interface PendingRequest {
  method: string;
  url: string;
  start: number;
}

/**
 * Extracts a URL string from any of fetch's accepted first-argument shapes.
 * @param input - The `input` argument passed to `fetch()`.
 * @returns The request URL as a string.
 */
function resolveFetchUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === "string") {
    return input;
  }
  if (input instanceof URL) {
    return input.toString();
  }
  return input.url;
}

/**
 * Patches window.fetch and XMLHttpRequest to emit a telemetry event per
 * outgoing request. Hand-rolled rather than pulled in from
 * `@opentelemetry/instrumentation-fetch` — that package targets the full
 * OTel SDK (TracerProvider, context propagation, span exporters) to produce
 * distributed-tracing spans, which is a lot of machinery for what we need
 * here: a method/url/status/duration event.
 *
 * @param tracker - The tracker to send `$http_request` events through.
 * @param eventName - The event_type to use for captured requests.
 * @param excludeUrlPrefix - Must be the tracker's own ingestion endpoint,
 *   or every flush would generate another captured event, which would
 *   eventually trigger another flush — an unbounded feedback loop.
 * @returns A teardown function that restores the original fetch/XHR.
 */
export function installNetworkCapture(
  tracker: Tracker,
  eventName: string,
  excludeUrlPrefix: string
): () => void {
  // Keep the exact original reference (for restoring on uninstall) separate
  // from a bound version (for calling it internally) — fetch throws
  // "Illegal invocation" if called unbound, but restoring the bound
  // wrapper instead of the literal original would make window.fetch !==
  // whatever it was before install, which matters to anything holding a
  // reference to compare against.
  const originalFetch = window.fetch;
  const callOriginalFetch = originalFetch.bind(window);

  /** Patched fetch: calls through to the original, then tracks an
   * `$http_request` event (unless the request was to `excludeUrlPrefix`). */
  window.fetch = async function (...args: Parameters<typeof fetch>): Promise<Response> {
    const [input, init] = args;
    const url = resolveFetchUrl(input);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const tracked = !url.startsWith(excludeUrlPrefix);
    const start = Date.now();

    try {
      const response = await callOriginalFetch(...args);
      if (tracked) {
        tracker.track(eventName, {
          method,
          url,
          status: response.status,
          ok: response.ok,
          duration_ms: Date.now() - start,
        });
      }
      return response;
    } catch (err) {
      if (tracked) {
        tracker.track(eventName, {
          method,
          url,
          status: 0,
          ok: false,
          duration_ms: Date.now() - start,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      throw err;
    }
  };

  const pending = new WeakMap<XMLHttpRequest, PendingRequest>();
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  /** Patched open(): records method/url for this request instance, then
   * calls through to the original (unmodified) open(). */
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL): void {
    pending.set(this, { method: String(method).toUpperCase(), url: url.toString(), start: 0 });
    // open() is overloaded (2-arg vs 5-arg with async/username/password), so
    // this forwards the call's actual arguments rather than re-declaring
    // every overload here.
    // eslint-disable-next-line prefer-rest-params
    originalOpen.apply(this, arguments as unknown as Parameters<typeof XMLHttpRequest.prototype.open>);
  };

  /** Patched send(): calls through to the original, and tracks an
   * `$http_request` event once the request completes (`loadend`), unless
   * it was to `excludeUrlPrefix`. */
  XMLHttpRequest.prototype.send = function (
    this: XMLHttpRequest,
    ...args: Parameters<typeof XMLHttpRequest.prototype.send>
  ): ReturnType<typeof XMLHttpRequest.prototype.send> {
    const meta = pending.get(this);
    if (meta) {
      meta.start = Date.now();
      this.addEventListener("loadend", () => {
        if (meta.url.startsWith(excludeUrlPrefix)) {
          return;
        }
        tracker.track(eventName, {
          method: meta.method,
          url: meta.url,
          status: this.status,
          ok: this.status >= 200 && this.status < 300,
          duration_ms: Date.now() - meta.start,
        });
      });
    }
    return originalSend.apply(this, args);
  };

  return () => {
    window.fetch = originalFetch;
    XMLHttpRequest.prototype.open = originalOpen;
    XMLHttpRequest.prototype.send = originalSend;
  };
}
