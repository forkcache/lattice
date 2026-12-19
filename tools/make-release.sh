#!/usr/bin/env bash
# Builds both VSIX packages and zips them with both install guides.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
version=$(node -p "require('$root/package.json').version")

npm --prefix "$root" run package >/dev/null

folder="$root/dist/lattice-$version"
zip="$root/dist/lattice-$version.zip"
rm -rf "$folder" "$zip"
mkdir -p "$folder"
cp "$root/dist/lattice-git-$version.vsix" "$root/dist/lattice-db-$version.vsix" "$folder/"
cp "$root/docs/INSTALL.md" "$root/docs/AGENT-INSTALL.md" "$folder/"
(cd "$root/dist" && zip -qr "lattice-$version.zip" "lattice-$version")
echo "dist/lattice-$version.zip"
