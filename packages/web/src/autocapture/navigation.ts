import type { Tracker } from "@happeo/usage-events-monitoring-core";

/**
 * Tracks the initial pageview plus every SPA navigation. pushState/
 * replaceState don't fire any native event, so — like every SPA analytics
 * SDK (GA, Segment, PostHog, Amplitude) — this patches both and also
 * listens for popstate (back/forward).
 *
 * @param tracker - The tracker to send `$pageview` events through.
 * @param eventName - The event_type to use for captured pageviews.
 * @returns A teardown function that restores the original History methods
 *   and removes the popstate listener.
 */
export function installNavigationCapture(tracker: Tracker, eventName: string): () => void {
  let lastUrl = window.location.href;

  /** Tracks a pageview if the URL has actually changed since the last one. */
  const trackPageview = (): void => {
    const url = window.location.href;
    if (url === lastUrl) {
      return;
    }
    const referrer = lastUrl;
    lastUrl = url;
    tracker.track(eventName, { url, referrer });
  };

  tracker.track(eventName, { url: lastUrl, referrer: document.referrer || undefined });

  // Keep the exact original references (for restoring on uninstall)
  // separate from bound versions (for calling internally) — restoring a
  // bound wrapper instead of the literal original would leave
  // history.pushState !== whatever it was before install.
  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;
  const callOriginalPushState = originalPushState.bind(history);
  const callOriginalReplaceState = originalReplaceState.bind(history);

  history.pushState = function (
    ...args: Parameters<typeof history.pushState>
  ): ReturnType<typeof history.pushState> {
    const result = callOriginalPushState(...args);
    trackPageview();
    return result;
  };

  history.replaceState = function (
    ...args: Parameters<typeof history.replaceState>
  ): ReturnType<typeof history.replaceState> {
    const result = callOriginalReplaceState(...args);
    trackPageview();
    return result;
  };

  window.addEventListener("popstate", trackPageview);

  return () => {
    history.pushState = originalPushState;
    history.replaceState = originalReplaceState;
    window.removeEventListener("popstate", trackPageview);
  };
}
