# Sunstone

Phone-friendly map of Nova Scotia crown land with live GPS. Tells you whether you're standing on crown land, works with no cell signal once loaded, and installs to the home screen.

Data sources, their terms and required credits are tracked in [ATTRIBUTIONS.md](ATTRIBUTIONS.md).

Crown land data: Province of Nova Scotia open data (Crown Land, Dept. of Natural Resources), Open Government Licence – Nova Scotia. For reference only; parcel lines are not a legal survey.

Offline street map and land use (residential, commercial, industrial): © OpenStreetMap contributors, via a Nova Scotia extract of the Protomaps basemap. The map archives this app serves (`basemap/`, and the province maps on `ns-hunting-maps`) are derived from OpenStreetMap and are made available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Land use areas are what's mapped in OpenStreetMap, not legal zoning. The archive is split into `basemap/ns.pmtiles.*` parts of 24 MB (under the 25 MB hosting limit); the app joins them.

Protected areas, in `protected.geojson`, rebuilt by `tools/build-ns-protected.mjs` ("Build Nova Scotia protected areas" workflow):
- Wilderness areas, nature reserves, national parks, national wildlife areas and land trust properties and easements: The Nova Scotia Protected Areas System (Nova Scotia Environment and Climate Change), Open Government Licence – Nova Scotia.
- First Nations reserves: Canada Lands Survey System administrative boundaries, Natural Resources Canada, Open Government Licence – Canada.
- Provincial parks, wildlife management areas, game sanctuaries and migratory bird sanctuaries: Nova Scotia Topographic Database, Delimiters line layer (Province of Nova Scotia), Open Government Licence – Nova Scotia. The build joins the boundary lines into areas.
- The Valleyview Provincial Park addition, which that layer doesn't have: Canadian Protected and Conserved Areas Database (Environment and Climate Change Canada), Open Government Licence – Canada.

Property lot lines: drawn live from Service Nova Scotia's NSPRD map service (no copy is stored in this repo). Used under the Province of Nova Scotia Restricted Geographic Services License (NSPRD), as GeoNOVA confirmed on 2026-12-11: the app shows the Province's disclaimer and people must accept it before the property lines turn on, credits the Province, and links to the licence (`nsprd-licence.pdf`, the copy GeoNOVA sent).
Canoe routes, portages and put-ins: © OpenStreetMap contributors (ODbL), in `canoe.geojson`.
Canoe Routes of Nova Scotia layer, in `canoe-guide.geojson` (off by default in the app): facts only (names, ratings, distances, put-ins, take-outs, carries) from *Canoe Routes of Nova Scotia* (Canoe Nova Scotia Association and Camping Association of Nova Scotia, 1983), written in our own words. The book's maps, drawings and text are not copied, and the scan is not in this repo. Lines and lake outlines are traced on OpenStreetMap water data (ODbL), from the app's own basemap, by `tools/canoe-guide/`.
Deer management zones: Province of Nova Scotia Provincial Landscape Viewer map service (Deer Zones layer), in `deer.geojson`.
Gold districts (Nova Scotia Department of Natural Resources and Renewables, NovaRoc "Historic Gold Mining Areas"), gold occurrences (NS Mineral Occurrence Database), gold tailings (NS Energy and Mines tailings areas) and abandoned mine openings (NS AMO database), in `gold.geojson`.
Hunting party sharing: positions are end-to-end encrypted with the party code and relayed through the app's own Cloudflare worker (a Durable Object per party, free plan): live over a WebSocket, or a check every 15 seconds over plain HTTPS on networks that block WebSockets. Temperature and wind: Data Source: Environment and Climate Change Canada (MSC GeoMet, HRDPS model). Ground elevation: Natural Resources Canada CDEM elevation API, Open Government Licence – Canada.
Wind layer: wind speed, direction and gusts from Environment and Climate Change Canada's HRDPS 2.5 km model (MSC GeoMet WCS), a 7x7 grid around the view refreshed every 5 minutes and kept on the phone for offline use.

## Backup codes

Layers > Backup code saves the party list, your name and map icon, the settings, markers (spot and type only), tracks (thinned lines), game scores and which offline maps are downloaded, so they come back on a new phone or a re-added home screen icon. No accounts: `backup.js` makes a random code (125 bits), works out an id, a write key and an AES-GCM key from it, and sends the worker only the id, the write key and ciphertext (`/b/<id>`, a Durable Object with a 192 KB, 10,000-backup and 200-new-a-day cap). Big backups are gzipped first, and offline maps download again on restore. A lost code can't be recovered. Changes save by themselves.

## Other provinces and territories

Each province gets a data pack in `prov/<code>/` (built by `tools/build-provinces.mjs` in the "Build province data" workflow; the provinces to build are listed in `tools/build-args.txt`). The app loads a pack only when you're in that province or tap "Load", keeps it on the phone, and shows that province's sources and a "reference only" notice the first time. Nova Scotia's own layers above are unchanged.

- Province and territory outlines (`prov/canada.geojson`, and a finer one in each pack): adapted from Statistics Canada, 2021 Census Cartographic Boundary Files, Statistics Canada Open Licence. This does not constitute an endorsement by Statistics Canada of this product.
- Protected and conserved areas: Canadian Protected and Conserved Areas Database (CPCAD), Environment and Climate Change Canada, Open Government Licence – Canada. Planning boundaries, not legal ones.
- First Nations reserves and other Indigenous lands: Canada Lands Survey System administrative boundaries, Natural Resources Canada, Open Government Licence – Canada.
- New Brunswick crown land, wildlife management zones, wildlife refuges and wildlife management areas: Province of New Brunswick open data (GeoNB), Open Government Licence – New Brunswick.
- Prince Edward Island: outline, protected areas and reserves only. PEI's own wildlife management areas and public land come from GeoLinc, whose terms don't allow reuse, so they're left out.

Street maps for other provinces are cut from the Protomaps daily planet build (© OpenStreetMap contributors, ODbL) by the "Deploy province street maps" workflow (`tools/build-maps.sh`, provinces in `tools/maps-args.txt`) and served from a second free Cloudflare worker, `ns-hunting-maps` (`maps-site/`), listed in its `maps.json`.

Topo map: Natural Resources Canada Toporama (CanVec), Open Government Licence – Canada.

Satellite: Esri World Imagery through ArcGIS Location Platform. `ESRI_KEY` in app.js is a Location Platform API key (free account; Esri allows commercial and revenue-earning apps on Location Platform with a key; pay-as-you-go stays off so it can't bill; the key is restricted to the app's address). The map shows "Powered by Esri" and the imagery's sources, as Esri's attribution rules ask. Without a key there's no satellite map: Esri's keyless public tiles are for non-commercial use only. Satellite tiles follow Esri's 24-hour cache time (`Cache-Control: max-age=86400`): sw.js keeps them in their own cache (crown-esri-v1), refreshes tiles viewed in the last 7 days once they're 12 hours old and there's signal (at most 1,500 a sweep, only while the app is open), and drops any tile over 24 hours old only once it has confirmed it can fetch tiles again, so a trip with no service keeps the map. Esri's free tier is 2 million basemap tiles a month.

Third-party libraries in `vendor/` (Leaflet, PMTiles, protomaps-leaflet and what they bundle) are BSD, MIT or ISC licensed; their notices are in `vendor/LICENSES.txt`.

Gear shop links are Amazon.ca Associates links (lists and tracking ID in game.js). Amazon's operating agreement asks for the exact line "As an Amazon Associate I earn from qualifying purchases.", which the shop, the first-run notice and the privacy note show.

## My activities

People tick Hunting, Paddling, Hiking and/or Sailing (asked on first open, changed under Layers). Hunting owns the zones, legal hours and seasons, hunting warnings, shooting direction, scent cones and Oh Deer! (under Tools › Hunting). The gear shop (Tools › Gear shop) lists gear for every ticked activity. Anyone who used the app before the choice existed is set to Hunting. `?for=paddling` (or `hunting`, `hiking`, `sailing`) on a shared link ticks that box on a new phone. Other people's shooting directions and the warnings about them show in every mode.

## Party marker storage (Cloudflare Worker, free plan)

`worker/` holds a tiny Cloudflare Worker that keeps every party's shared markers permanently, so a party's map survives even if everyone leaves. Markers are encrypted on the phones with the party code; the worker only stores opaque blobs.

It deploys from `.github/workflows/deploy-worker.yml` and needs one repository secret, `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers"); `CLOUDFLARE_ACCOUNT_ID` is optional. The workflow finds the account, creates the workers.dev address and the KV namespace if needed, deploys, and writes the worker address into `config.json`. On the free plan (no card on file) going over the daily limits makes requests fail until midnight UTC; it never bills.
