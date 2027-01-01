# Data sources and attributions

Every outside data source and library Sunstone ships, with its terms, the credit it needs and where it's used. Last reviewed 2027-01-01.

**Before adding a source:** check that its terms are free and allow commercial use (the app earns from affiliate links), add it here, and add its credit to Data sources in the app (`index.html`, or `PROV_SOURCES` in `app.js` for provinces). Sources that are only being considered don't belong here.

The credit wording below is what the app shows, shortened where noted. This is a reading of each owner's published terms, not legal advice.

## Open items

- **NR&R map layers, commercial use not clearly allowed** (provincial parks, wildlife management areas, game sanctuaries, migratory bird sanctuaries): the [NovaRoc map service](https://novarocmaps.novascotia.ca/arcgis/rest/services/NovaRoc/MapServer) they came from states no licence. NR&R's [digital data licence](nrr-data-licence.txt) now ships with the app. It mentions reselling and only asks for a credit and a copy, so under it our reading is that commercial use is fine, but nothing ties it to these layers. Checked 2027-01-01, for replacing them:
  - Migratory bird sanctuaries: the federal [Canadian Protected and Conserved Areas Database](https://open.canada.ca/data/en/dataset/6c343726-1e92-451a-876a-76e17d398a1c) (OGL – Canada) has all 8 names.
  - Provincial parks: that database has 65 of the app's 105 park names.
  - Wildlife management areas: it has 2 of 16. Game sanctuaries: none. No open dataset for these was found, so they need the Province's written permission.
- **Historic gold districts:** same service, but mining data from the branch whose licence page this is, so our reading is that the licence covers them and allows commercial use.
- **Canoe Routes of Nova Scotia:** permission hasn't been asked.
- **Hunting season dates and rules:** typed in from a Province of Nova Scotia booklet. No reuse licence for the booklet was found, and permission hasn't been asked. The Province's [website copyright terms](https://www.novascotia.ca/copyright) require a licence for commercial reproduction.
- The Open Government Licence – Nova Scotia page couldn't be re-read at this review (it blocks automated readers). Dataset records still name that licence.

## Nova Scotia

| Data | Where used | Source | Licence or terms |
|---|---|---|---|
| Crown land | `crown.geojson` | [Crown Land](https://open.canada.ca/data/en/dataset/faef7b10-6357-8918-ad93-26d64ad82c83), Province of Nova Scotia | [OGL – Nova Scotia](https://novascotia.ca/opendata/licence.asp) |
| Deer management zones | `deer.geojson` | Provincial Landscape Viewer map service (Deer Zones layer). The Province also publishes [Deer Management Zones](https://open.canada.ca/data/en/dataset/6b92fd2f-908d-9c13-b876-9d73813b0c8a) as open data. | OGL – Nova Scotia (named on the open dataset; the map service's own terms weren't checked) |
| Wilderness areas, nature reserves, provincial and national parks, national wildlife areas, land trust properties and easements | `protected.geojson` | [Nova Scotia Protected Areas System](https://open.canada.ca/data/en/dataset/21a1cbdc-7a9d-cdf0-d272-6dbb965e97dc), NS Environment and Climate Change | OGL – Nova Scotia |
| Provincial parks, wildlife management areas, game sanctuaries, migratory bird sanctuaries (a federal designation) | `protected.geojson` | NS Natural Resources and Renewables map service (NovaRoc) | [NR&R digital data licence](nrr-data-licence.txt); see open items |
| Historic gold districts | `gold.geojson` | NovaRoc "Historic Gold Mining Areas" | [NR&R digital data licence](nrr-data-licence.txt); see open items |
| Gold occurrences | `gold.geojson` | [NS Mineral Occurrence Database](https://novascotia.ca/natr/meb/download/dp002md.asp) | OGL – Nova Scotia |
| Gold tailings | `gold.geojson` | [NS Mine Tailings Database](https://novascotia.ca/natr/meb/download/dp533md.asp) | OGL – Nova Scotia |
| Abandoned mine openings | `gold.geojson` | [Abandoned Mine Openings Database](https://novascotia.ca/natr/meb/download/dp010md.asp) | OGL – Nova Scotia |
| First Nations reserves | `protected.geojson` | Canada Lands Survey System administrative boundaries, Natural Resources Canada | [OGL – Canada](https://open.canada.ca/en/open-government-licence-canada) |
| Property lot lines | Drawn live; no copy stored | Service Nova Scotia NSPRD map service | [Restricted Geographic Services License (NSPRD)](nsprd-licence.pdf) |
| Hunting season dates and legal hunting rules | `hunt.js` | [2026 Hunting and Fur Harvesting Summary of Regulations](https://novascotia.ca/natr/hunt/pdf/Hunting-and-Furharvesting-Summary-of-Regulations.pdf) (dates and rules only, checked 2026-12-18; update each year) | See open items |
| Canoe Routes of Nova Scotia | `canoe-guide.geojson` (off by default), built by `tools/canoe-guide/` | *Canoe Routes of Nova Scotia* (Canoe Nova Scotia Association and Camping Association of Nova Scotia, 1983): names, ratings, distances, put-ins, take-outs and carries, in our own words. Its maps, drawings and text aren't copied and the scan isn't in this repo. Lines are traced on OpenStreetMap water data. | Book: **permission hasn't been asked.** Lines: ODbL |

### Required credits

- **OGL – Nova Scotia:** "Contains information licensed under the Open Government Licence – Nova Scotia."
- **NR&R layers:** name Nova Scotia Natural Resources and Renewables as the source, say the data is provided as is, and include a copy of the licence (`nrr-data-licence.txt`).
- **NSPRD:** "Contains information obtained under license from the Province of Nova Scotia which is provided without warranty or liability for errors or omissions." People must accept the Province's disclaimer before the lines turn on.
- **Canoe Routes of Nova Scotia:** the app names the book and its publishers, says its maps and text aren't reproduced and that conditions aren't verified, and credits OpenStreetMap for the water data.

## Canada-wide

| Data | Where used | Source | Licence | Credit shown |
|---|---|---|---|---|
| Street map, land use, trails, offline map files | `basemap/` and the `ns-hunting-maps` workers | © OpenStreetMap contributors, via [Protomaps](https://protomaps.com) builds | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | "© [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, via Protomaps." The served map files are offered under the ODbL. |
| Canoe routes, portages, put-ins | `canoe.geojson` | © OpenStreetMap contributors | ODbL 1.0 | Same as above |
| Topo map, ground elevation, hillshade, slope | Live (Toporama, CDEM, HRDEM) | Natural Resources Canada | [OGL – Canada](https://open.canada.ca/en/open-government-licence-canada) | "Contains information licensed under the Open Government Licence – Canada." |
| Weather, wind, forecasts, rain and snow radar | Live (MSC GeoMet), also through `worker/` | Environment and Climate Change Canada | [ECCC Data Servers End-use Licence](https://eccc-msc.github.io/open-data/licence/readme_en/) | "Data Source: Environment and Climate Change Canada" |
| Province and territory outlines | `prov/canada.geojson`, `prov/*/outline.geojson` | Statistics Canada, 2021 Census Cartographic Boundary Files | [Statistics Canada Open Licence](https://www.statcan.gc.ca/en/reference/licence) | "Adapted from Statistics Canada, 2021 Census Cartographic Boundary Files. This does not constitute an endorsement by Statistics Canada of this product." |
| Protected and conserved areas outside NS | `prov/*/protected.geojson` | [Canadian Protected and Conserved Areas Database](https://open.canada.ca/data/en/dataset/6c343726-1e92-451a-876a-76e17d398a1c), ECCC | OGL – Canada | Source name, the OGL – Canada statement, and that boundaries are for planning, not legal ones |
| Reserves and other Indigenous lands outside NS | `prov/*/reserves.geojson` | Canada Lands Survey System, Natural Resources Canada | OGL – Canada | Source name and the OGL – Canada statement |
| Satellite imagery and labels | Live; caching rules in the [README](README.md) | Esri World Imagery, ArcGIS Location Platform (API key) | Location Platform terms and the Esri Master Agreement | "Powered by [Esri](https://www.esri.com)" and "Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community" |

## Other provinces

Built by `tools/build-provinces.mjs` into `prov/<code>/`.

| Province and data | Licence | Credit wording |
|---|---|---|
| New Brunswick: crown land, wildlife management zones, refuges and management areas (GeoNB) | [OGL – New Brunswick](https://www.snb.ca/e/2000/data-E.html) | "Contains information licensed under the Open Government Licence – New Brunswick." |
| Ontario: unpatented crown land (planning use only), wildlife management units, crown game preserves (Ministry of Natural Resources) | [OGL – Ontario](https://www.ontario.ca/page/open-government-licence-ontario) | "Contains information licensed under the Open Government Licence – Ontario." |
| Manitoba: game hunting areas | [OpenMB Information and Data Use License](https://www.gov.mb.ca/asset_library/en/legal/OpenMB-Information-Data-Use-Licence.pdf) | "Contains information from the Government of Manitoba, licensed under the OpenMB Information and Data Use License (Manitoba.ca/OpenMB)." |
| Saskatchewan: wildlife management zones | [Standard Unrestricted Use Data Licence 2.0](https://gisappl.saskatchewan.ca/Html5Ext/Resources/GOS_Standard_Unrestricted_Use_Data_Licence_v2.0.pdf) | "Contains information licensed under the Government of Saskatchewan Standard Unrestricted Use Data Licence (Version 2.0)." |
| Alberta: wildlife management units | [OGL – Alberta](https://open.alberta.ca/licence) | "Contains information licensed under the Open Government Licence – Alberta." |
| British Columbia: wildlife management units | [OGL – British Columbia](https://www2.gov.bc.ca/gov/content/data/policy-standards/open-data/open-government-licence-bc) | "Contains information licensed under the Open Government Licence – British Columbia." |
| Yukon: game management areas (generalized, not for legal use) | [OGL – Yukon](https://yukon.ca/en/your-government/open-government/open-government-licence-yukon) | "Contains information licensed under the Open Government Licence – Yukon." |

Prince Edward Island, Quebec, Newfoundland and Labrador, the Northwest Territories and Nunavut have only the Canada-wide layers.

## Libraries

Leaflet, PMTiles, protomaps-leaflet and what they bundle, in `vendor/`, under BSD, MIT and ISC licences. Full notices: [vendor/LICENSES.txt](vendor/LICENSES.txt).
