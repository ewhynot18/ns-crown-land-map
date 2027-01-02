# Canoe Routes of Nova Scotia builder

Makes `canoe-guide.geojson` from `routes.py` (facts, in our own words) and `spec.py` (put-in and take-out points),
tracing each route over the water in the app's own offline basemap. Not run by any workflow.

The layer is out of the app for now (see `ATTRIBUTIONS.md`), so nothing here is deployed.

    pip install pmtiles mapbox-vector-tile shapely scipy numpy pillow
    cd tools/canoe-guide
    python3 extract.py          # reads ../../basemap into ns.pmtiles and ns.pkl
    python3 run.py              # all routes, or: python3 run.py 2 51   (out/<n>.json and a picture to check)
    python3 build.py && cp canoe-guide.geojson ../../

The book itself is not in this repo. Do not add its maps, drawings, text or scans.
