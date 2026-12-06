"""Settings shared by the bench map data pipeline."""

# Inclusive start and exclusive end, in seconds after GTFS service-day midnight.
PEAK_WINDOWS = (
    ("am", 7 * 3600, 9 * 3600),
    ("pm", 16 * 3600, 18 * 3600),
)
BENCH_MATCH_METERS = 30

# 2020–2024 ACS 5-year detailed tables. B18101 bins come from table labels.
ACS_YEAR = 2024
ACS_COLUMNS = {
    "B01001": [1, *range(20, 26), *range(44, 50)],
    "B18101": [],
    "B25044": [1, 3, 10],
    "B08301": [1, 10],
}
