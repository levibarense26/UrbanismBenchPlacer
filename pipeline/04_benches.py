"""Prepare the mandatory review of nearest-stop matches for club bench points."""
import argparse
import csv
from pathlib import Path

import geopandas as gpd

from settings import BENCH_MATCH_METERS

ROOT = Path(__file__).resolve().parents[1]
LAYERS = ("First Round Bench Locations.geojson", "Second Round.geojson", "Round 3.geojson")


def read_benches():
    import pandas as pd
    parts = []
    for number, filename in enumerate(LAYERS, 1):
        layer = gpd.read_file(ROOT / "data" / "raw" / "benches" / filename)
        if layer.crs is None or not layer.geometry.geom_type.eq("Point").all():
            raise ValueError(f"Review the CRS and point geometries in {filename}.")
        layer["bench_id"] = [f"r{number}_{index:02}" for index in range(1, len(layer) + 1)]
        parts.append(layer.to_crs(26917))
    return gpd.GeoDataFrame(pd.concat(parts, ignore_index=True), crs=26917)


def read_stops(path):
    import pandas as pd
    frame = pd.read_csv(path, dtype={"stop_id": str})
    if frame.stop_id.duplicated().any() or frame.empty:
        raise ValueError("The stop table must have unique IDs and contain stops.")
    points = gpd.points_from_xy(frame.stop_lon, frame.stop_lat)
    return gpd.GeoDataFrame(frame, geometry=points, crs=4326).to_crs(26917)


def review_rows(benches, stops):
    from collections import Counter
    rows = []
    for bench in benches.itertuples():
        distances = stops.geometry.distance(bench.geometry)
        nearest = distances.min()
        tied = stops.loc[distances.sub(nearest).abs().le(0.000001)]
        candidates = sorted(tied.stop_id)
        within = nearest <= BENCH_MATCH_METERS
        match = candidates[0] if within and len(candidates) == 1 else ""
        flags = []
        if not within:
            flags.append("no_stop_within_threshold")
        if len(candidates) > 1:
            flags.append("nearest_stop_tie")
        rows.append(dict(bench_id=bench.bench_id, bench_name=bench.Name,
                         matched_stop_id=match, distance_m=round(nearest, 2),
                         nearest_stop_ids="|".join(candidates), flag="|".join(flags)))
    counts = Counter(row["matched_stop_id"] for row in rows if row["matched_stop_id"])
    for row in rows:
        if counts[row["matched_stop_id"]] > 1:
            row["flag"] = "|".join(filter(None, (row["flag"], "multiple_benches_for_stop")))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stops", type=Path, help="Intermediate stop CSV from 01_gtfs_stops.py")
    args = parser.parse_args()
    rows = review_rows(read_benches(), read_stops(args.stops))
    with (ROOT / "data" / "bench_match_review.csv").open("x", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


if __name__ == "__main__":
    main()

