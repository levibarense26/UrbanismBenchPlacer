"""Pull and review OpenStreetMap bench and shelter evidence near TheRide boarding stops."""
import argparse
import csv
import json
from collections import Counter
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import geopandas as gpd

from settings import BENCH_MATCH_METERS

ROOT = Path(__file__).resolve().parents[1]
STOP_FILE = ROOT / "data/stops.geojson"
DATA = ROOT / "data"
ENDPOINTS = (
    "https://ovp.dresel.systems/api-na/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
)


def make_query(stops, shelters=False):
    min_x, min_y, max_x, max_y = stops.total_bounds
    # Pad by more than 30 m to keep edge candidates in the snapshot.
    bounds = f"{min_y-.001:.6f},{min_x-.001:.6f},{max_y+.001:.6f},{max_x+.001:.6f}"
    selectors = [
        'nwr["amenity"="bench"]',
        'nwr["highway"="bus_stop"]["bench"="yes"]',
        'nwr["public_transport"~"^(platform|stop_position)$"]["bench"="yes"]',
        'nwr["amenity"="bus_station"]["bench"="yes"]',
    ]
    if shelters:
        selectors = [
            'nwr["amenity"="shelter"]',
            'nwr["highway"="bus_stop"]["shelter"~"^(yes|separate)$"]',
            'nwr["public_transport"~"^(platform|stop_position)$"]["shelter"~"^(yes|separate)$"]',
            'nwr["amenity"="bus_station"]["shelter"~"^(yes|separate)$"]',
        ]
    lines = "\n".join(f"  {selector}({bounds});" for selector in selectors)
    return f"[out:json][timeout:35];\n(\n{lines}\n);\nout center;\n"


def fetch_snapshot(query):
    errors = []
    for endpoint in ENDPOINTS:
        url = f"{endpoint}?{urlencode({'data': query})}"
        request = Request(url, headers={"User-Agent": "MichiganUrbanismBenchAudit/1.0"})
        try:
            with urlopen(request, timeout=42) as response:
                snapshot = json.load(response)
            if snapshot.get("remark") or not isinstance(snapshot.get("elements"), list):
                raise ValueError("Overpass returned a partial or invalid snapshot.")
            return {"endpoint": endpoint, "query": query, "response": snapshot}
        except (URLError, TimeoutError, ValueError, OSError) as error:
            errors.append(f"{endpoint}: {error}")
    raise RuntimeError("\n".join(errors))


def osm_points(elements, shelters=False):
    records = []
    for item in elements:
        coords = item if item["type"] == "node" else item.get("center")
        if not coords:
            raise ValueError(f"Missing coordinate for OSM {item['type']}/{item['id']}")
        tags = item["tags"]
        references = {key: value for key, value in tags.items() if key == "ref" or key.startswith("ref:")}
        if shelters:
            source = "standalone_shelter" if tags.get("amenity") == "shelter" else "transit_shelter"
        else:
            source = "standalone_bench" if tags.get("amenity") == "bench" else "transit_bench_yes"
        records.append(dict(osm_type=item["type"], osm_id=item["id"], source=source,
                            shelter_type=tags.get("shelter_type", ""),
                            osm_name=tags.get("name", ""), refs=references,
                            lat=coords["lat"], lon=coords["lon"]))
    if not records:
        raise ValueError("The OSM snapshot returned no bench features. Review query coverage.")
    return gpd.GeoDataFrame(records, geometry=gpd.points_from_xy(
        [r["lon"] for r in records], [r["lat"] for r in records]), crs=4326)


def gtfs_codes(feed):
    with (feed / "stops.txt").open(encoding="utf-8-sig", newline="") as stream:
        return {row["stop_id"]: row["stop_code"].strip() for row in csv.DictReader(stream)}


def audit(stops, points, codes):
    stops = stops.to_crs(26917)
    source = points.to_crs(26917)
    rows = []
    for osm in source.itertuples():
        distances = stops.geometry.distance(osm.geometry)
        nearby = distances[distances.le(BENCH_MATCH_METERS)].sort_values()
        for rank, (index, distance) in enumerate(nearby.items(), 1):
            stop = stops.loc[index]
            code = codes[stop.stop_id]
            matches_ref = bool(code and any(code in [part.strip() for part in value.split(";")] for value in osm.refs.values()))
            evidence = "matched_transit_ref" if matches_ref and osm.source in ("transit_bench_yes", "transit_shelter") else "check_location"
            rows.append(dict(osm_url=f"https://www.openstreetmap.org/{osm.osm_type}/{osm.osm_id}",
                             osm_type=osm.osm_type, osm_id=osm.osm_id, source=osm.source,
                             osm_name=osm.osm_name, shelter_type=osm.shelter_type, osm_refs=json.dumps(osm.refs, ensure_ascii=False),
                             osm_lat=osm.lat, osm_lon=osm.lon, stop_id=stop.stop_id,
                             stop_code=code, stop_name=stop.stop_name, distance_m=distance,
                             nearby_stop_count=len(nearby), proximity_rank=rank,
                             club_bench=stop.bench_source == "club", evidence=evidence))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--feed", type=Path, default=DATA / "raw/gtfs_S1000304")
    parser.add_argument("--snapshot", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--download", action="store_true", help="Fetch a fresh snapshot from Overpass")
    parser.add_argument("--shelters", action="store_true", help="Audit shelters instead of benches")
    args = parser.parse_args()
    if args.output.exists() or (args.download and args.snapshot.exists()):
        raise FileExistsError("Select new output paths to preserve previous evidence.")
    stops = gpd.read_file(STOP_FILE)[["stop_id", "stop_name", "bench_source", "geometry"]]
    if args.download:
        snapshot = fetch_snapshot(make_query(stops, args.shelters))
        with args.snapshot.open("x", encoding="utf-8") as stream:
            json.dump(snapshot, stream, ensure_ascii=False)
    else:
        snapshot = json.loads(args.snapshot.read_bytes())
    response = snapshot["response"]
    points = osm_points(response["elements"], args.shelters)
    rows = audit(stops, points, gtfs_codes(args.feed))
    if not rows:
        raise ValueError("No stop-feature pairs were within the review threshold.")
    with args.output.open("x", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    print("Source:", snapshot["endpoint"], response.get("osm3s", {}).get("timestamp_osm_base"))
    print("Features:", dict(Counter(points.source)))
    print("Pairs:", dict(Counter((row["source"], row["evidence"]) for row in rows)))
    print("Stops with candidates:", len({row["stop_id"] for row in rows}))
    print("Direct transit reference matches:", len({row["stop_id"] for row in rows if row["evidence"] == "matched_transit_ref"}))


if __name__ == "__main__":
    main()


