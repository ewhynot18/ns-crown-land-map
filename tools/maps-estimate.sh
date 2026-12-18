#!/usr/bin/env bash
# Prints how big each province's street map would be at a few zoom levels, without downloading it,
# so the maps can be split across free Cloudflare workers (20,000 files of 256 KB each per worker).
set -euo pipefail
source tools/maps-regions.sh
BUILD=$(curl -fsS https://build-metadata.protomaps.dev/builds.json | jq -r '[.[] | select(.version|startswith("4."))] | last | .key')
for r in nb pe nl qc on mb sk ab bc yt nt nu; do
  for z in 14 13 12; do
    out=$(./pmtiles extract "https://build.protomaps.com/$BUILD" "/tmp/x.pmtiles" --bbox="${BBOX[$r]}" --maxzoom=$z --dry-run 2>&1 | grep -oE "archive size of [0-9.]+ [kMG]?B" || true)
    echo "$r z$z: $out"
  done
done
