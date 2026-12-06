"""Download Census ACS estimate and MOE tables for Washtenaw County."""
import csv
import json
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from settings import ACS_YEAR, ACS_COLUMNS

ROOT = Path(__file__).resolve().parents[1]


def read_key():
    env_file = ROOT / ".env"
    if not os.environ.get("CENSUS_API_KEY") and env_file.exists():
        for line in env_file.read_text(encoding="utf-8-sig").splitlines():
            name, _, value = line.partition("=")
            if name.strip() == "CENSUS_API_KEY":
                os.environ["CENSUS_API_KEY"] = value.strip()
                break
    if not os.environ.get("CENSUS_API_KEY"):
        raise SystemExit("CENSUS_API_KEY is missing.")
    return os.environ["CENSUS_API_KEY"]


def fetch(url):
    try:
        with urlopen(url, timeout=45) as response:
            return json.load(response) if response.status != 204 else []
    except HTTPError as error:
        raise SystemExit(f"Census request returned HTTP {error.code}.") from None
    except (URLError, TimeoutError, ValueError):
        raise SystemExit("Census request failed or returned invalid JSON.") from None


def verified_columns(base, table, indices):
    variables = fetch(f"{base}/groups/{table}.json")["variables"]
    if table == "B18101":
        bins = [int(code[7:-1]) for code, item in variables.items()
                if code.endswith("E") and code.startswith(table + "_")
                and item["label"].rstrip(":").endswith("!!With a disability")]
        if len(bins) != 12:
            raise SystemExit("Review the B18101 disability categories.")
        indices = [1, *sorted(bins)]
    columns = [f"{table}_{i:03}{suffix}" for i in indices for suffix in "EM"]
    for code in columns:
        if code not in variables:
            raise SystemExit(f"Missing Census variable {code}.")
        if code.endswith("E"):
            print(code, variables[code]["label"])
    return columns


def fetch_county(base, table, columns, key):
    levels = ("block group", "tract") if table == "B18101" else ("block group",)
    for level in levels:
        query = {"get": ",".join(["NAME", *columns]), "for": level + ":*",
                 "in": "state:26 county:161", "key": key}
        rows = fetch(f"{base}?{urlencode(query)}")
        if len(rows) > 1:
            if table == "B18101" and level == "block group":
                total = rows[0].index("B18101_001E")
                if not any(row[total] and int(row[total]) >= 0 for row in rows[1:]):
                    continue
            return level, rows
    raise SystemExit(f"No Census data returned for {table}.")


def main():
    key = read_key()
    base = f"https://api.census.gov/data/{ACS_YEAR}/acs/acs5"
    pulls = {}
    for table, indices in ACS_COLUMNS.items():
        columns = verified_columns(base, table, indices)
        level, rows = fetch_county(base, table, columns, key)
        filename = f"acs{ACS_YEAR}_{table}_{level.replace(' ', '_')}.csv"
        path = ROOT / "data" / "raw" / filename
        if path.exists():
            raise FileExistsError(path)
        pulls[path] = rows
        print(filename, len(rows) - 1, "rows")
    for path, rows in pulls.items():
        with path.open("x", newline="", encoding="utf-8") as stream:
            csv.writer(stream).writerows(rows)


if __name__ == "__main__":
    main()

