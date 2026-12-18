#!/usr/bin/env bash
# Cuts province street maps out of the daily Protomaps planet build (OpenStreetMap data, ODbL) and splits each
# into 256 KB parts for the free static map host (Cloudflare Workers static assets, no partial downloads).
# Run by .github/workflows/deploy-maps.yml. Regions to build are listed in tools/maps-args.txt.
set -euo pipefail
OUT=mapsdist
mkdir -p "$OUT"
# bounding boxes (west,south,east,north), a little wider than each province so border towns are whole
declare -A BBOX=(
  [nb]="-69.10,44.55,-63.70,48.10"
  [pe]="-64.45,45.90,-61.90,47.10"
)
declare -A NAME=( [nb]="New Brunswick" [pe]="Prince Edward Island" )
BUILD=$(curl -fsS https://build-metadata.protomaps.dev/builds.json | jq -r '[.[] | select(.version|startswith("4."))] | last | .key')
VER=${BUILD%.pmtiles}
echo "Planet build: $BUILD"
echo "{" > "$OUT/maps.json.tmp"
first=1
for r in $(cat tools/maps-args.txt); do
  bb=${BBOX[$r]:?no bbox for $r}
  echo "== $r $bb"
  ./pmtiles extract "https://build.protomaps.com/$BUILD" "/tmp/$r.pmtiles" --bbox="$bb" --maxzoom=14 --download-threads=8
  size=$(stat -c %s "/tmp/$r.pmtiles")
  mkdir -p "$OUT/v/$VER"
  python3 - "$r" "/tmp/$r.pmtiles" "$OUT/v/$VER" <<'PY'
import sys
r, src, dst = sys.argv[1:]
with open(src, "rb") as f:
    i = 0
    while True:
        b = f.read(262144)
        if not b: break
        open(f"{dst}/{r}.pmtiles.{i}", "wb").write(b); i += 1
print("parts", i)
PY
  parts=$(( (size + 262143) / 262144 ))
  [ $first = 1 ] || echo "," >> "$OUT/maps.json.tmp"; first=0
  printf ' "%s": {"n": "%s", "path": "v/%s/%s.pmtiles.", "size": %s, "partSize": 262144, "parts": %s, "ver": "%s", "bounds": [%s]}' \
    "$r" "${NAME[$r]}" "$VER" "$r" "$size" "$parts" "$VER" "$bb" >> "$OUT/maps.json.tmp"
  echo "$r: $size bytes, $parts parts"
done
echo "}" >> "$OUT/maps.json.tmp"
jq . "$OUT/maps.json.tmp" > "$OUT/maps.json" && rm "$OUT/maps.json.tmp"
cp maps-site/_headers "$OUT/"
cat "$OUT/maps.json"
find "$OUT" -type f | wc -l; du -sh "$OUT"
