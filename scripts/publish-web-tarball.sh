#!/usr/bin/env bash
# Builds packages/web, packs it into a tarball, and commits that tarball
# straight into this repo so consumers can depend on it via a public
# raw.githubusercontent.com URL - see README.md "Publishing the web package"
# for why (npm has no support for installing a single package out of a
# subdirectory of a git repo, and GitHub Packages requires auth even for
# public packages, so a committed tarball + raw URL is the simplest zero-auth
# option for a public repo).
#
# Usage: scripts/publish-web-tarball.sh
#
# What it does:
#   1. Bumps packages/web's patch version (so the tarball filename changes -
#      raw.githubusercontent.com caches by URL for a few minutes, and a new
#      filename means a consumer can never get served a stale build).
#   2. Builds and npm-packs a fresh tarball.
#   3. Removes any previously committed tarball(s) so the repo doesn't
#      accumulate old builds, force-adds the new one, commits, and pushes.
#   4. Prints the raw.githubusercontent.com URL and the npm install command
#      to run in a consumer repo (e.g. react-ng-bridge).
set -euo pipefail

SDK_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB_DIR="$SDK_ROOT/packages/web"
REPO_SLUG="happeo/usage-events-sdk"
BRANCH="main"

cd "$SDK_ROOT"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Working tree has uncommitted changes - commit or stash first." >&2
  exit 1
fi

cd "$WEB_DIR"

echo "Bumping patch version..."
npm version patch --no-git-tag-version --no-commit-hooks >/dev/null
VERSION="$(node -p "require('./package.json').version")"

echo "Building..."
npm run build

echo "Packing..."
TARBALL="$(npm pack)"
echo "Packed packages/web/${TARBALL}"

cd "$SDK_ROOT"

# Drop any previously committed tarball(s) so the repo doesn't accumulate
# old builds - only the current version's tarball should ever be tracked.
OLD_TARBALLS="$(git ls-files 'packages/web/*.tgz' | grep -v "packages/web/${TARBALL}" || true)"
if [[ -n "$OLD_TARBALLS" ]]; then
  echo "Removing previous tarball(s):"
  echo "$OLD_TARBALLS"
  echo "$OLD_TARBALLS" | xargs git rm -q
fi

git add -f "packages/web/${TARBALL}"
git commit -m "Publish web SDK tarball v${VERSION}"
git push origin "$BRANCH"

RAW_URL="https://raw.githubusercontent.com/${REPO_SLUG}/${BRANCH}/packages/web/${TARBALL}"

echo
echo "Published: ${RAW_URL}"
echo
echo "In a consumer repo (e.g. react-ng-bridge), update with:"
echo "  npm install @happeo/usage-events-monitoring-web@${RAW_URL} --legacy-peer-deps"
