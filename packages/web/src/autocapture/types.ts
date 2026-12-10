export interface AutocaptureOptions {
  /** Capture clicks. Default true. */
  clicks?: boolean;
  /** Set to an attribute name (e.g. "data-tracker") to only capture a
   * click if the clicked element or one of its ancestors carries it.
   * Default `false` — capture every click, period; requiring opt-in
   * tagging meant most real-world clicks (nav links, buttons without the
   * attribute) were silently never captured at all. Note this only ever
   * gates *whether* a click is captured — regardless of this setting, a
   * `data-tracker` value is always attached to captured `$click` events as
   * `data_tracker` when present (matches the existing Pendo integration's
   * convention, see docs/current-pendo-setup.md), so a dashboard can be
   * built off that tag alone without the tag ever having gated capture. */
  clickAttribute?: string | false;
  /** Capture pageviews (initial load + SPA navigations via pushState/
   * replaceState/popstate). Default true. */
  pageviews?: boolean;
  /** Capture outgoing fetch/XHR requests (method, url, status, duration).
   * Requests to the tracker's own ingestion endpoint are always excluded,
   * regardless of this setting, to avoid a feedback loop. Default true. */
  network?: boolean;
  /** Override the event_type strings autocapture sends. Defaults are
   * "$click" / "$pageview" / "$http_request" — a "$"-prefixed namespace
   * (the same convention PostHog and other SDKs use) to keep these
   * SDK-generated events from colliding with an app's own event names,
   * which the SDK otherwise has no opinion on. */
  eventNames?: {
    click?: string;
    pageview?: string;
    httpRequest?: string;
  };
}
