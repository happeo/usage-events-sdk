// These exist as host globals on web, React Native and Node, but aren't part
// of plain ES2020 lib types (they're defined by the DOM/Node lib files we
// deliberately don't pull in, since that would wrongly imply web- or
// Node-only APIs are available to platform-agnostic core code). Declare just
// enough of each to type-check against.
declare const console: {
  log: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
};

declare function setInterval(handler: () => void, timeout: number): unknown;
declare function clearInterval(handle: unknown): void;

declare function fetch(
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  }
): Promise<{ ok: boolean; status: number }>;
