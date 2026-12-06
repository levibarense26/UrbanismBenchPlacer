"""Read a local fixed-schedule GTFS feed and calculate weekday stop service."""

import argparse
import csv
import json
from collections import defaultdict
from datetime import date
from pathlib import Path

from settings import PEAK_WINDOWS


def read_table(feed, name, *, optional=False):
    path = feed / name
    if optional and not path.exists():
        return []
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def active_services(feed, day):
    if day.weekday() >= 5:
        raise ValueError("Choose a Monday through Friday service date.")
    date_code = day.strftime("%Y%m%d")
    weekday = ("monday", "tuesday", "wednesday", "thursday", "friday")[day.weekday()]
    calendar = read_table(feed, "calendar.txt", optional=True)
    exceptions = read_table(feed, "calendar_dates.txt", optional=True)
    active = {
        row["service_id"] for row in calendar
        if row["start_date"] <= date_code <= row["end_date"] and row[weekday] == "1"
    }
    active.update(row["service_id"] for row in exceptions
                  if row["date"] == date_code and row["exception_type"] == "1")
    active.difference_update(row["service_id"] for row in exceptions
                             if row["date"] == date_code and row["exception_type"] == "2")
    if not active:
        raise ValueError(f"No active GTFS services on {day}.")
    return active


def departure_seconds(value):
    parts = (value or "").split(":")
    if len(parts) != 3 or any(not part.isascii() or not part.isdigit() for part in parts):
        return None
    hour, minute, second = map(int, parts)
    if minute >= 60 or second >= 60:
        return None
    return hour * 3600 + minute * 60 + second


def weekday_visits(feed, services):
    trip_routes = {row["trip_id"]: row["route_id"] for row in read_table(feed, "trips.txt")
                   if row["service_id"] in services}
    route_names = {row["route_id"]: row["route_short_name"].strip()
                   for row in read_table(feed, "routes.txt")}
    if not trip_routes:
        raise ValueError("The active services have no trips.")
    if any(row["trip_id"] in trip_routes
           for row in read_table(feed, "frequencies.txt", optional=True)):
        raise ValueError("Active frequency-based trips require expansion before analysis.")
    visits = defaultdict(list)
    for row in read_table(feed, "stop_times.txt"):
        if row["trip_id"] in trip_routes and row.get("pickup_type") != "1":
            visits[row["stop_id"]].append(
                (row["trip_id"], departure_seconds(row.get("departure_time")),
                 route_names.get(trip_routes[row["trip_id"]], ""))
            )
    return visits


def summarize_stops(feed, visits):
    for stop in read_table(feed, "stops.txt"):
        if stop.get("location_type") not in (None, "", "0"):
            continue
        events = visits.get(stop["stop_id"], ())
        departures = sorted(seconds for _, seconds, _ in events if seconds is not None)
        result = {key: stop[key] for key in ("stop_id", "stop_name", "stop_lat", "stop_lon")}
        result["weekday_trips"] = len({trip_id for trip_id, _, _ in events})
        result["routes"] = json.dumps(sorted({route for _, _, route in events if route}))
        result["missing_route_names"] = len({trip for trip, _, route in events if not route})
        result["missing_departure_times"] = len(events) - len(departures)
        gap_counts = []
        gap_seconds = 0
        for name, start, end in PEAK_WINDOWS:
            times = [second for second in departures if start <= second < end]
            result[f"{name}_departures"] = len(times)
            result[f"{name}_gap_seconds"] = sum(b - a for a, b in zip(times, times[1:]))
            gap_counts.append(len(times) - 1)
            gap_seconds += result[f"{name}_gap_seconds"]
        result["peak_headway_min"] = (
            gap_seconds / sum(gap_counts) / 60 if all(count > 0 for count in gap_counts) else None
        )
        yield result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("feed", type=Path, help="Directory containing unpacked GTFS text files")
    parser.add_argument("service_date", type=date.fromisoformat, help="YYYY-MM-DD")
    parser.add_argument("output", type=Path, help="New intermediate CSV file")
    args = parser.parse_args()
    services = active_services(args.feed, args.service_date)
    rows = list(summarize_stops(args.feed, weekday_visits(args.feed, services)))
    if not rows:
        raise ValueError("No ordinary boarding stops in the feed.")
    with args.output.open("x", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    missing_names = sum(row["missing_route_names"] for row in rows)
    print(f"Boardable stop-trip pairs without a route short name: {missing_names}")
    print(f"{args.service_date}: active services {', '.join(sorted(services))}; {len(rows)} stops")


if __name__ == "__main__":
    main()
