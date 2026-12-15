#!/bin/bash
# Usage: scripts/release.sh 1.2.0
# Sets the version, builds the zip, commits and tags. Pushing is left to you.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="${1:?Usage: scripts/release.sh <version>}"
grep -q "^## \[$VERSION\]" CHANGELOG.md || { echo "❌ Add a '## [$VERSION]' section to CHANGELOG.md first"; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "❌ Commit or stash your changes first"; exit 1; }
sed -i '' -E "s/\"version\": \"[^\"]+\"/\"version\": \"$VERSION\"/" extension/manifest.json
make dist
git add -A
git commit -qm "Release $VERSION"
git tag "v$VERSION"
echo
echo "Ready. To publish:"
echo "  git push && git push origin v$VERSION"
