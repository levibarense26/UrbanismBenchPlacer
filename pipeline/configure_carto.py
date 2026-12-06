"""Generate the browser config from the public CARTO Basemaps key."""
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KEY_NAMES = ("CARTO_BASEMAPS_API_KEY", "CARTO_API_KEY")


def read_key():
    values = {}
    dotenv = ROOT / ".env"
    if dotenv.is_file():
        for line in dotenv.read_text(encoding="utf-8-sig").splitlines():
            name, separator, value = line.strip().removeprefix("export ").partition("=")
            if separator and name.strip() in KEY_NAMES:
                values[name.strip()] = value.strip().strip("'\"")
    for name in KEY_NAMES:
        if key := os.environ.get(name) or values.get(name):
            return key
    raise SystemExit("Set CARTO_BASEMAPS_API_KEY in the project root .env or environment.")


def main():
    path = ROOT / "site" / "data" / "carto.local.json"
    path.write_text(json.dumps({"basemapKey": read_key()}) + "\n", encoding="utf-8")
    print("Wrote site/data/carto.local.json.")


if __name__ == "__main__":
    main()

