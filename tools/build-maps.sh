#!/usr/bin/env bash
# Cuts province street maps out of the daily Protomaps planet build (OpenStreetMap data, ODbL) and splits each
# into 256 KB parts for the free static map host (Cloudflare Workers static assets, no partial downloads).
# Run by .github/workflows/deploy-maps.yml, once for each map worker; regions, zooms and groups are in tools/maps-regions.sh.
set -euo pipefail
G=${1:?usage: build-maps.sh <worker group>}
source tools/maps-regions.sh
OUT=mapsdist-$G
rm -rf "$OUT"; mkdir -p "$OUT"
REGIONS=$(for r in "${!GROUP[@]}"; do if [ "${GROUP[$r]}" = "$G" ]; then echo "$r"; fi; done | sort)
echo "Group $G (${WORKER[$G]}): $REGIONS"
BUILD=$(curl -fsS https://build-metadata.protomaps.dev/builds.json | jq -r '[.[] | select(.version|startswith("4."))] | last | .key')
VER=${BUILD%.pmtiles}
echo "Planet build: $BUILD"
echo "{" > "$OUT/maps.json.tmp"
first=1
for r in $REGIONS; do
  bb=${BBOX[$r]:?no bbox for $r}
  echo "== $r $bb"
  ./pmtiles extract "https://build.protomaps.com/$BUILD" "/tmp/$r.pmtiles" --bbox="$bb" --maxzoom=${ZOOM[$r]} --download-threads=8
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
  echo "$r: $size bytes, $parts parts, zoom ${ZOOM[$r]}"
  rm -f "/tmp/$r.pmtiles"
done
echo "}" >> "$OUT/maps.json.tmp"
jq . "$OUT/maps.json.tmp" > "$OUT/maps.json" && rm "$OUT/maps.json.tmp"
rm -f /tmp/*.pmtiles
cp maps-site/_headers "$OUT/"
cat "$OUT/maps.json"
n=$(find "$OUT" -type f | wc -l); du -sh "$OUT"; echo "$n files"
# a free worker takes at most 20,000 files
[ "$n" -le 19500 ] || { echo "::error::Group $G has $n files, over the free limit"; exit 1; }
