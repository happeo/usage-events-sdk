# usage-events-monitoring SDK

Client SDKs for emitting usage/analytics events to our own event-ingestion
service - the in-house replacement for Pendo's client-side tracking.

This is an npm workspace with three packages:

| Package | Path | Target |
|---|---|---|
| `@happeo/usage-events-monitoring-core` | `packages/core` | Shared tracker, batcher, event envelope, transport - used by the other two packages, not usually installed directly |
| `@happeo/usage-events-monitoring-web` | `packages/web` | Browser SDK (autocapture, beacon-flush on unload, localStorage-backed queue) |
| `@happeo/usage-events-monitoring-react-native` | `packages/react-native` | React Native SDK (app-state-based flush, its own storage adapter) |

## Development

```bash
npm install
npm run build       # builds all three packages
npm run test        # runs all three packages' test suites
npm run typecheck
npm run dev:web      # Vite dev server for packages/web, with a demo page
```

## Publishing the web package

This repo is **public**, but it is not published to any npm registry.
That's a deliberate choice, not an oversight:

- npm has no support for installing a single package out of a subdirectory
  of a git repo (`"pkg": "github:org/repo"` installs the *repo root*, which
  here is just the private workspace manifest - there's no way to tell it
  "but actually use `packages/web`").
- GitHub Packages (npm registry hosted on GitHub) would solve that, but it
  requires an authenticated `npm install` even for genuinely public
  packages - which defeats the point of this repo being public.

So instead, `packages/web`'s built output is packed into a `.tgz` and
committed directly into this repo. Consumers install it via npm's
tarball-URL dependency syntax, pointed at the raw file on GitHub:

```json
"@happeo/usage-events-monitoring-web": "https://raw.githubusercontent.com/happeo/usage-events-sdk/main/packages/web/happeo-usage-events-monitoring-web-<version>.tgz"
```

That's a zero-auth, zero-registry install - the tarball is just a public
file served over HTTPS.

**To publish a new build** after changing `packages/web`'s source:

```bash
scripts/publish-web-tarball.sh
```

This bumps the package's patch version (so the tarball filename changes -
raw.githubusercontent.com caches a URL for a few minutes, so a new filename
guarantees a consumer never gets served a stale build), builds, packs,
replaces the previously committed tarball, commits, and pushes. It prints
the new raw URL and the exact `npm install` command to run in a consumer
repo afterwards.

**Caveat:** this is a frozen snapshot, not a live/semver-resolved
dependency. A consumer only picks up a new build when someone re-runs that
`npm install ...@<url>` command there - there's no "always get the latest"
install for a tarball URL.

`packages/core` and `packages/react-native` aren't published anywhere yet;
`packages/web` bundles core directly, so this hasn't been needed so far.
