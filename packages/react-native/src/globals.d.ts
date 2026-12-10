// `console` is a host global on React Native (via Hermes/JSC) but isn't part
// of plain ES2020 lib types. See core/src/globals.d.ts for the same pattern.
declare const console: {
  log: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
};
