"""Join the weekday stops to ACS geographies and calculate priority scores."""
import argparse
import json
from itertools import combinations
from pathlib import Path

import geopandas as gpd
import pandas as pd

from settings import ACS_YEAR, IMPACT_PRODUCT_FIELD, IMPACT_PRODUCT_INPUTS

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
SCORE_INPUTS = {
    "need_score": ["pct_65_plus", "pct_disability"],
    "impact_score": ["weekday_trips", "peak_headway_min"],
    "equity_score": ["pct_zero_vehicle", "pct_transit_commute"],
}
FIELDS = {
    "B01001": "pct_65_plus",
    "B18101": "pct_disability",
    "B25044": "pct_zero_vehicle",
    "B08301": "pct_transit_commute",
}


def read_stops(path):
    frame = pd.read_csv(path, dtype={"stop_id": str})
    frame["routes"] = frame["routes"].map(json.loads)
    if not frame.stop_lon.between(-180, 180).all() or not frame.stop_lat.between(-90, 90).all():
        raise ValueError("Review stop coordinates before joining.")
    point = gpd.points_from_xy(frame.stop_lon, frame.stop_lat)
    columns = ["stop_id", "stop_name", "weekday_trips", "peak_headway_min", "routes"]
    return gpd.GeoDataFrame(frame[columns], geometry=point, crs=4326)


def join_polygons(stops):
    path = RAW / f"cb_{ACS_YEAR}_26_bg_500k.zip"
    blocks = gpd.read_file(str(path))
    blocks = blocks.loc[blocks.COUNTYFP.eq("161"), ["GEOID", "geometry"]]
    joined = stops.sjoin(blocks.to_crs(4326), how="left", predicate="intersects")
    counts = joined.groupby("stop_id").GEOID.count()
    ambiguous = counts[counts.gt(1)].index
    joined.loc[joined.stop_id.isin(ambiguous), "GEOID"] = pd.NA
    joined = joined.drop_duplicates("stop_id").drop(columns="index_right")
    return joined, list(ambiguous)


def read_estimates(table):
    paths = list(RAW.glob(f"acs{ACS_YEAR}_{table}_*.csv"))
    if len(paths) != 1:
        raise ValueError(f"Expected exactly one verified raw {table} CSV.")
    frame = pd.read_csv(paths[0], dtype=str, keep_default_na=False)
    key = frame.state + frame.county + frame.tract
    if "block group" in frame:
        key += frame["block group"]
    frame.index = key
    columns = [c for c in frame if c.startswith(table + "_") and c.endswith("E")]
    estimates = frame[columns].apply(pd.to_numeric, errors="coerce")
    return estimates.where(estimates.ge(0)), len(key.iloc[0])


def join_census(stops):
    zero_groups = []
    for table, field in FIELDS.items():
        estimates, geo_length = read_estimates(table)
        total = estimates.pop(f"{table}_001E")
        numerator = estimates.sum(axis=1, min_count=len(estimates.columns))
        rates = 100 * numerator / total.where(total.gt(0))
        stops[field] = stops.GEOID.str[:geo_length].map(rates.where(rates.between(0, 100)))
        if table == "B01001":
            zero_groups = total.index[total.eq(0)].tolist()
    stops.loc[stops.GEOID.isin(zero_groups), list(FIELDS.values())] = float("nan")
    return zero_groups


def percentile(values):
    ranks = values.rank(method="average", ascending=True)
    count = values.count()
    if count <= 1:
        return ranks * 50
    return 100 * (ranks - 1).div(count - 1)


def score(stops):
    for label, fields in SCORE_INPUTS.items():
        ranked_fields = [f"pctl_{field}" for field in fields]
        for field, ranked in zip(fields, ranked_fields):
            stops[ranked] = percentile(stops[field])
        if label != "impact_score":
            stops[label] = stops[ranked_fields].mean(axis=1, skipna=False)
    trips, gap = IMPACT_PRODUCT_INPUTS
    stops[IMPACT_PRODUCT_FIELD] = stops[trips] * stops[gap]
    stops["impact_score"] = percentile(stops[IMPACT_PRODUCT_FIELD])


def write_report(stops, ambiguous, zero_groups):
    report = [
        "## Stop join and scores", "",
        f"- Stop rows: {len(stops)}",
        f"- Stops without a unique Washtenaw polygon: {', '.join(stops.loc[stops.GEOID.isna(), 'stop_id']) or 'none'}",
        f"- Stops on multiple polygons, left unassigned: {', '.join(ambiguous) or 'none'}",
        f"- Zero-population block groups: {', '.join(zero_groups) or 'none'}",
        "- Each input uses ascending average-tie ranks rescaled from 0 to 100. Longer headways rank higher. A sole non-null value ranks at 50.",
        "- Need and Equity average two input percentiles. Impact is the percentile of weekday trips times mean peak headway. Scores are null if either input is null. Correlations use pairwise complete rows.", "",
        "Null counts", "", "```", stops.drop(columns="geometry").isna().sum().to_string(), "```", "",
    ]
    corr = stops[list(SCORE_INPUTS)].corr()
    flags = [f"{left} and {right}: {corr.loc[left, right]:.3f}"
             for left, right in combinations(SCORE_INPUTS, 2) if corr.loc[left, right] > 0.8]
    report.extend(["Pearson correlation", "", "```", corr.round(3).to_string(), "```", "",
                   "- Pairs above 0.8: " + ("; ".join(flags) or "none"), ""])
    with (ROOT / "data" / "pipeline_log.md").open("a", encoding="utf-8") as stream:
        stream.write("\n".join(report))
    print(corr.round(3).to_string())
    print(stops.drop(columns="geometry").isna().sum().to_string())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stops", type=Path, default=RAW / "gtfs_weekday_stops.csv")
    parser.add_argument("--output", type=Path, default=RAW / "scored_stops_b25044.geojson")
    args = parser.parse_args()
    path = args.output
    if path.exists():
        raise FileExistsError(path)
    stops, ambiguous = join_polygons(read_stops(args.stops))
    zero_groups = join_census(stops)
    score(stops)
    with path.open("x", encoding="utf-8") as stream:
        stream.write(stops.to_json(na="null", drop_id=True))
    write_report(stops, ambiguous, zero_groups)


if __name__ == "__main__":
    main()

