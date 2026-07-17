#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Usage: npm run release:mac -- <version> [--publish]" >&2
  echo "Example: npm run release:mac -- 0.1.1" >&2
  exit 2
}

[[ $# -ge 1 && $# -le 2 ]] || usage
version="${1#v}"
mode="${2:---build-only}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][0-9A-Za-z.-]+)?$ ]] || usage
[[ "$mode" == "--build-only" || "$mode" == "--publish" ]] || usage
[[ "$(uname -s)" == "Darwin" ]] || { echo "macOS is required." >&2; exit 1; }

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "The working tree must be clean before creating a release build." >&2
  exit 1
fi

package_version="$(node -p "require('./package.json').version")"
tauri_version="$(node -p "require('./src-tauri/tauri.conf.json').version")"
cargo_version="$(awk -F ' *= *' '/^version = / { gsub(/\"/, "", $2); print $2; exit }' src-tauri/Cargo.toml)"
for entry in "package.json:$package_version" "tauri.conf.json:$tauri_version" "Cargo.toml:$cargo_version"; do
  if [[ "${entry#*:}" != "$version" ]]; then
    echo "Version mismatch in ${entry%%:*}: expected $version, found ${entry#*:}." >&2
    exit 1
  fi
done

npm run check:fast
npm run tauri build

case "$(uname -m)" in
  arm64) architecture="aarch64" ;;
  x86_64) architecture="x64" ;;
  *) echo "Unsupported architecture: $(uname -m)" >&2; exit 1 ;;
esac

artifact="src-tauri/target/release/bundle/dmg/Rasterbator_${version}_${architecture}.dmg"
[[ -f "$artifact" ]] || { echo "Expected artifact not found: $artifact" >&2; exit 1; }
checksum="src-tauri/target/release/bundle/dmg/Rasterbator_${version}_SHA256.txt"
(
  cd "$(dirname "$artifact")"
  shasum -a 256 "$(basename "$artifact")" > "$(basename "$checksum")"
)

echo "Release build: $artifact"
echo "Checksum:      $checksum"

if [[ "$mode" != "--publish" ]]; then
  echo "Build complete. Pass --publish to tag, push, and create the GitHub release."
  exit 0
fi

command -v gh >/dev/null || { echo "GitHub CLI is required to publish." >&2; exit 1; }
gh auth status >/dev/null
tag="v$version"
if git rev-parse "$tag" >/dev/null 2>&1; then
  echo "Tag already exists: $tag" >&2
  exit 1
fi

git tag -a "$tag" -m "Rasterbator $tag"
git push origin "$tag"
gh release create "$tag" "$artifact" "$checksum" \
  --title "Rasterbator $tag" \
  --generate-notes \
  --verify-tag
