# NS Hunting

Phone-friendly map of Nova Scotia crown land with live GPS. Tells you whether you're standing on crown land, works with no cell signal once loaded, and installs to the home screen.

Crown land data: Province of Nova Scotia open data (Crown Land, Dept. of Natural Resources), Open Government Licence – Nova Scotia. For reference only; parcel lines are not a legal survey.

Offline street map and land use (residential, commercial, industrial): © OpenStreetMap contributors (ODbL), via a Nova Scotia extract of the Protomaps basemap. Land use areas are what's mapped in OpenStreetMap, not legal zoning. The archive is split into `basemap/ns.pmtiles.*` parts of 24 MB (under the 25 MB hosting limit); the app joins them.

Protected areas (wilderness areas, nature reserves, provincial and national parks, wildlife management areas, game and bird sanctuaries, First Nations reserves, private land trusts): Province of Nova Scotia NovaRoc map service, saved in `protected.geojson`.

Property lot lines: drawn live from Service Nova Scotia's NSPRD map service (no copy is stored in this repo). Used under the Province of Nova Scotia Restricted Geographic Services License (NSPRD), as GeoNOVA confirmed on 2026-12-11: the app shows the Province's disclaimer and people must accept it before the property lines turn on, credits the Province, and links to the licence (`nsprd-licence.pdf`, the copy GeoNOVA sent).
Canoe routes, portages and put-ins: © OpenStreetMap contributors (ODbL), in `canoe.geojson`.
Deer management zones: Province of Nova Scotia Provincial Landscape Viewer map service (Deer Zones layer), in `deer.geojson`.
Gold districts (NovaRoc "Historic Gold Mining Areas"), gold occurrences (NS Mineral Occurrence Database), gold tailings (NS Energy and Mines tailings areas) and abandoned mine openings (NS AMO database), in `gold.geojson`.
Hunting party sharing: positions are end-to-end encrypted with the party code and relayed through the app's own Cloudflare worker (a Durable Object per party, free plan): live over a WebSocket, or a check every 15 seconds over plain HTTPS on networks that block WebSockets. Temperature and wind: Data Source: Environment and Climate Change Canada (MSC GeoMet, HRDPS model). Ground elevation: Natural Resources Canada CDEM elevation API, Open Government Licence – Canada.
Wind layer: wind speed, direction and gusts from Environment and Climate Change Canada's HRDPS 2.5 km model (MSC GeoMet WCS), a 7x7 grid around the view refreshed every 5 minutes and kept on the phone for offline use.

## Other provinces and territories

Each province gets a data pack in `prov/<code>/` (built by `tools/build-provinces.mjs` in the "Build province data" workflow; the provinces to build are listed in `tools/build-args.txt`). The app loads a pack only when you're in that province or tap "Load", keeps it on the phone, and shows that province's sources and a "reference only" notice the first time. Nova Scotia's own layers above are unchanged.

- Province and territory outlines (`prov/canada.geojson`, and a finer one in each pack): adapted from Statistics Canada, 2021 Census Cartographic Boundary Files, Statistics Canada Open Licence. This does not constitute an endorsement by Statistics Canada of this product.
- Protected and conserved areas: Canadian Protected and Conserved Areas Database (CPCAD), Environment and Climate Change Canada, Open Government Licence – Canada. Planning boundaries, not legal ones.
- First Nations reserves and other Indigenous lands: Canada Lands Survey System administrative boundaries, Natural Resources Canada, Open Government Licence – Canada.
- New Brunswick crown land, wildlife management zones, wildlife refuges and wildlife management areas: Province of New Brunswick open data (GeoNB), Open Government Licence – New Brunswick.
- Prince Edward Island: outline, protected areas and reserves only. PEI's own wildlife management areas and public land come from GeoLinc, whose terms don't allow reuse, so they're left out.

Street maps for other provinces are cut from the Protomaps daily planet build (© OpenStreetMap contributors, ODbL) by the "Deploy province street maps" workflow (`tools/build-maps.sh`, provinces in `tools/maps-args.txt`) and served from a second free Cloudflare worker, `ns-hunting-maps` (`maps-site/`), listed in its `maps.json`.

Topo map: Natural Resources Canada Toporama (CanVec), Open Government Licence – Canada.

Satellite: Esri World Imagery. Set `ESRI_KEY` in index.html to an ArcGIS Location Platform API key (free account; its free tier allows commercial apps, pay-as-you-go stays off so it can't bill; restrict the key to the app's address). Without a key the app falls back to Esri's public tiles, which are for non-commercial use only.

## Party marker storage (Cloudflare Worker, free plan)

`worker/` holds a tiny Cloudflare Worker that keeps every party's shared markers permanently, so a party's map survives even if everyone leaves. Markers are encrypted on the phones with the party code; the worker only stores opaque blobs.

It deploys from `.github/workflows/deploy-worker.yml` and needs one repository secret, `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers"); `CLOUDFLARE_ACCOUNT_ID` is optional. The workflow finds the account, creates the workers.dev address and the KV namespace if needed, deploys, and writes the worker address into `config.json`. On the free plan (no card on file) going over the daily limits makes requests fail until midnight UTC; it never bills.
