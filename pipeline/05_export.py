"""Export reviewed stops, GTFS route shapes, and website configuration."""
import argparse
import csv
import json
import math
from collections import defaultdict
from pathlib import Path

from settings import ACS_YEAR

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
RAW = DATA / "raw"
VARIABLES = {
    "pct_65_plus": ("Age 65+", "%", "Share of residents age 65 or older in the stop's block group (ACS B01001)."),
    "pct_disability": ("Disability", "%", "Share of the civilian noninstitutionalized population with a disability in the stop's tract (ACS B18101)."),
    "weekday_trips": ("Weekday trips", "trips", "Distinct scheduled weekday trips that allow boarding at this stop (TheRide GTFS)."),
    "peak_headway_min": ("Peak headway", "min", "Average gap between departures across routes within 7–9 a.m. and 4–6 p.m., requiring at least two departures in each peak (TheRide GTFS)."),
    "pct_zero_vehicle": ("Households without a vehicle", "%", "Share of occupied households with no vehicle available in the stop's block group (ACS B25044)."),
    "pct_transit_commute": ("Public transit commute", "%", "Share of workers age 16 or older commuting by public transit in the stop's block group (ACS B08301)."),
}
SCORES = {
    "need_score": ("Need", "Higher where more nearby residents are older or have a disability.", ["pct_65_plus", "pct_disability"]),
    "impact_score": ("Impact", "Higher at stops with more weekday trips and longer gaps between peak departures.", ["weekday_trips", "peak_headway_min"]),
    "equity_score": ("Equity", "Higher where more nearby households lack a vehicle or more workers commute by transit.", ["pct_zero_vehicle", "pct_transit_commute"]),
}


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def collection(features):
    return {"type": "FeatureCollection", "features": features}


def feature(kind, coordinates, properties):
    return {"type": "Feature", "geometry": {"type": kind, "coordinates": coordinates}, "properties": properties}


def approved_osm_sources(filename, ids):
    path = DATA / filename
    rows = read_csv(path) if path.exists() else []
    sources = {row["stop_id"]: row["evidence"] for row in rows}
    if len(rows) != len(sources) or set(sources) - ids:
        raise ValueError(f"Review duplicate or missing GTFS IDs in {filename}.")
    return sources


def export_stops(scored_path=RAW / "scored_stops_b25044.geojson"):
    approved = read_csv(DATA / "bench_matches_approved.csv")
    approved_ids = [row["approved_stop_id"] for row in approved
                    if row["approval"] not in ("inactive_detour", "active_no_stop_id")]
    if not all(approved_ids) or len(set(approved_ids)) != len(approved_ids):
        raise ValueError("Approved stop IDs must be present and unique.")
    scored = json.loads(scored_path.read_text(encoding="utf-8"))
    ids = {item["properties"]["stop_id"] for item in scored["features"]}
    if missing := set(approved_ids) - ids:
        raise ValueError(f"Review approved IDs missing from the feed: {sorted(missing)}")
    bench_ids = set(approved_ids)
    osm_sources = approved_osm_sources("osm_benches_approved.csv", ids)
    shelters = approved_osm_sources("osm_shelters_approved.csv", ids)
    features = []
    for item in scored["features"]:
        row = item["properties"]
        props = {key: row[key] for key in ("stop_id", "stop_name", *SCORES, *VARIABLES)}
        props.update({f"pctl_{key}": row[f"pctl_{key}"] for key in VARIABLES})
        props["routes"] = row["routes"]
        stop_id = row["stop_id"]
        props["bench_source"] = "club" if stop_id in bench_ids else osm_sources.get(stop_id)
        props["osm_shelter_source"] = shelters.get(stop_id)
        props["has_bench"] = bool(props["bench_source"] or props["osm_shelter_source"])
        for key in (name for name in VARIABLES if name.startswith("pct_")):
            if props[key] is not None:
                props[key] = round(props[key], 1)
        features.append(feature("Point", item["geometry"]["coordinates"], props))
    return collection(features)


def export_routes(feed):
    route_shapes = defaultdict(set)
    for trip in read_csv(feed / "trips.txt"):
        if trip.get("shape_id"):
            route_shapes[trip["route_id"]].add(trip["shape_id"])
    points = defaultdict(list)
    for row in read_csv(feed / "shapes.txt"):
        coordinates = [float(row["shape_pt_lon"]), float(row["shape_pt_lat"])]
        points[row["shape_id"]].append((int(row["shape_pt_sequence"]), coordinates))
    features = []
    for route in read_csv(feed / "routes.txt"):
        route_id = route["route_id"]
        lines = [[pair[1] for pair in sorted(points[shape])]
                 for shape in sorted(route_shapes[route_id]) if len(points[shape]) >= 2]
        if not lines:
            raise ValueError(f"Route {route_id} has no usable GTFS shapes.")
        props = {key: route[key] for key in ("route_id", "route_short_name")}
        features.append(feature("MultiLineString", lines, props))
    return collection(features)


def export_unlinked_benches():
    rows = read_csv(DATA / "bench_matches_approved.csv")
    features = []
    for row in rows:
        if row["approval"] != "active_no_stop_id":
            continue
        coordinates = [float(row["longitude"]), float(row["latitude"])]
        props = {
            "bench_id": row["bench_id"],
            "bench_name": row["bench_name"],
            "bench_count": int(row["bench_count"]),
            "stop_id": None,
            "has_bench": True,
            "status_note": row["status_note"],
        }
        features.append(feature("Point", coordinates, props))
    return collection(features)


def make_config(stops, feed):
    coordinates = [item["geometry"]["coordinates"] for item in stops["features"]]
    lng, lat = zip(*coordinates)
    bounds = [[min(lat), min(lng)], [max(lat), max(lng)]]
    center = [(min(lat) + max(lat)) / 2, (min(lng) + max(lng)) / 2]
    def mercator(latitude):
        angle = math.radians(latitude)
        return math.asinh(math.tan(angle)) / (2 * math.pi)
    span = max((max(lng) - min(lng)) / 360, mercator(max(lat)) - mercator(min(lat)))
    zoom = min(17, max(0, math.floor(math.log2(1 / span)))) if span else 17
    info = read_csv(feed / "feed_info.txt")[0]
    decision_config = json.loads(Path(__file__).with_name("tier2_config.json").read_text(encoding="utf-8"))
    return {
        **decision_config,
        "center": center, "zoom": zoom, "bounds": bounds, "default_score": "impact_score",
        "unlinked_benches_file": "benches_unlinked.geojson",
        "scores": {key: dict(label=label, description=description, variables=variables)
                   for key, (label, description, variables) in SCORES.items()},
        "variables": {key: dict(label=label, unit=unit, definition=definition)
                      for key, (label, unit, definition) in VARIABLES.items()},
        "data_vintage": {"gtfs_version": info["feed_version"], "gtfs_start": info["feed_start_date"],
                         "gtfs_end": info["feed_end_date"], "service_date": "2026-12-01", "acs_year": ACS_YEAR,
                         "disability_geography": "tract", "zero_vehicle_geography": "block group"},
        "sources": ["Transit scheduling, geographic, and real-time data provided by permission of AAATA/TheRide",
                    "U.S. Census Bureau ACS 5-year estimates and cartographic boundaries",
                    "Michigan Urbanism bench inventory", "Bench evidence from OpenStreetMap contributors (ODbL)"],
        "help": ["Choose Need, Impact, or Equity to see how stops rank.",
                 "Scores use percentiles among stops in this dataset and should be read as relative rankings.",
                 "Select a stop to see its three scores and the underlying data.",
                 "Dark navy markers show Michigan Urbanism benches. White markers show OpenStreetMap benches or shelters. Hollow gray circles indicate missing scores."],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scored", type=Path, default=RAW / "scored_stops_b25044.geojson")
    parser.add_argument("--stops-only", type=Path, help="Export only stops to a new file")
    args = parser.parse_args()
    stops = export_stops(args.scored)
    if args.stops_only:
        with args.stops_only.open("x", encoding="utf-8") as stream:
            json.dump(stops, stream, ensure_ascii=False, allow_nan=False)
        return
    feed = RAW / "gtfs_S1000304"
    routes = export_routes(feed)
    benches = export_unlinked_benches()
    config = make_config(stops, feed)
    site = ROOT / "site" / "data"
    outputs = {DATA / "stops.geojson": stops, DATA / "routes.geojson": routes,
               site / "stops.geojson": stops, site / "routes.geojson": routes,
               DATA / "benches_unlinked.geojson": benches,
               site / "benches_unlinked.geojson": benches, site / "config.json": config}
    for path in outputs:
        if path.exists():
            raise FileExistsError(path)
    site.mkdir(parents=True, exist_ok=True)
    for path, value in outputs.items():
        encoded = json.dumps(value, ensure_ascii=False, allow_nan=False)
        with path.open("x", encoding="utf-8") as stream:
            stream.write(encoded + "\n")


if __name__ == "__main__":
    main()


