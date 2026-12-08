# NS Crown Land Map

Phone-friendly map of Nova Scotia crown land with live GPS. Tells you whether you're standing on crown land, works with no cell signal once loaded, and installs to the home screen.

Crown land data: Province of Nova Scotia open data (Crown Land, Dept. of Natural Resources). For reference only; parcel lines are not a legal survey.

Offline street map and land use (residential, commercial, industrial): © OpenStreetMap contributors (ODbL), via a Nova Scotia extract of the Protomaps basemap. Land use areas are what's mapped in OpenStreetMap, not legal zoning. The archive is split into `basemap/ns.pmtiles.*` parts to stay under GitHub's file size limit; the app joins them.

Protected areas (wilderness areas, nature reserves, provincial and national parks, wildlife management areas, game and bird sanctuaries, First Nations reserves, private land trusts): Province of Nova Scotia NovaRoc map service, saved in `protected.geojson`.

Property lot lines: Province of Nova Scotia property records (NSPRD) map service, cut into z14 vector tiles in `lots/lots.pmtiles.0`.
Canoe routes, portages and put-ins: © OpenStreetMap contributors (ODbL), in `canoe.geojson`.
Deer management zones: Province of Nova Scotia Provincial Landscape Viewer map service (Deer Zones layer), in `deer.geojson`.
Gold districts (NovaRoc "Historic Gold Mining Areas"), gold occurrences (NS Mineral Occurrence Database), gold tailings (NS Energy and Mines tailings areas) and abandoned mine openings (NS AMO database), in `gold.geojson`.
Hunting party sharing: positions are end-to-end encrypted with the party code and relayed through ntfy.sh; temperature and terrain elevation from Open-Meteo.
Wind layer: current wind on a 0.5° grid over Nova Scotia from Open-Meteo, refreshed every 5 minutes on a 7x7 grid around the view and kept on the phone for offline use.

## Party marker storage (Cloudflare Worker, free plan)

`worker/` holds a tiny Cloudflare Worker that keeps every party's shared markers permanently, so a party's map survives even if everyone leaves. Markers are encrypted on the phones with the party code; the worker only stores opaque blobs.

It deploys from `.github/workflows/deploy-worker.yml` and needs one repository secret, `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers"); `CLOUDFLARE_ACCOUNT_ID` is optional. The workflow finds the account, creates the workers.dev address and the KV namespace if needed, deploys, and writes the worker address into `config.json`. On the free plan (no card on file) going over the daily limits makes requests fail until midnight UTC; it never bills.
