# Phase 0 findings

## Inventory

The Final Project folder was empty before inspection and is outside a Git repository. The Urban Analytics source was inspected without editing or rerunning its notebooks. The inspected source files opened successfully.

```text
Urban Analytics/
  Urban-Analytics.ipynb                     66-cell working analysis
  UrbanAnalytics.ipynb                      one empty cell
  urbananalytics                            zero-byte file
  AAATA GTFS/                               13 GTFS text tables and __MACOSX/
  Urbanism Club Bus Bench Locations/        three source GeoJSON point layers
  ann_arbor_census_2024/                    city-tract CSV and GeoJSON
    place/ and tract/                       2024 Michigan boundary shapefiles and sidecars
  age65_bench_map/                          ACS age CSV, tract CSV/GeoJSON, map PNG/SVG, stop categories
  walking_bench_map/                        map PNG/SVG and stop categories
  stop_analysis_outputs/                    condensed notebook, metadata, audit and analysis CSVs,
                                            stop GeoPackage, tract summary CSV, and figure PNG/SVG
    submission_outputs/                   contains census_cache/
```

The substantive write-up is in the working and condensed notebooks. No standalone Python script, README, separate write-up, or GTFS ZIP was found. The audit used both notebooks and inspected the saved tabular and spatial data. The __MACOSX archive metadata was excluded.

## What the previous analysis did

1. Loaded the three bench layers and TheRide point and schedule data. Validated the stop IDs and coordinates and projected the spatial layers to a shared coordinate system.
2. Selected ordinary stops whose points intersect the Ann Arbor city boundary, including points on the boundary. The saved analysis covers 646 stops out of 1,060 feed points. All 646 have weekday service in the saved analysis.
3. Selected one Tuesday schedule, counted boardable stop visits, and calculated separate AM and PM median gaps across routes.
4. Pulled ACS commute and household attributes for Washtenaw tracts, joined them to tract geometry by GEOID, and attached whole-tract values to stops. A later section added age 65+ to a separate tract layer.
5. Compared stops near club bench records with other stops, summarized medians, ran exploratory permutations with a fixed seed, and checked 50, 100, and 150 m proximity thresholds. The condensed notebook instead assigned one nearest stop per location. The notebooks produced walking and age maps, service comparisons, and a tract-level plot of age, transit commuting, and bench records.

## GTFS and service measures

The local unpacked feed identifies AAATA (TheRide), agency ID 1179, time zone America/New_York, and version **S1000302**. The publisher validity period in feed_info.txt is August 23, 2026 through January 30, 2027. All three rows in calendar.txt run September 12, 2026 through January 30, 2027 inclusive. The feed covers December 4, 2026 by its calendar. The public developer page links the GTFS archive and does not identify its version, so the latest upstream version remains unverified. [TheRide developer files](https://www.theride.org/business/software-developers)

Both notebooks select **Tuesday, October 27, 2026**. They select service IDs using the weekday flag and inclusive calendar dates, add exception type 1, and remove type 2 for that date. Only service ID 3 remains. The local frequencies.txt has only a header. Stop times join to the active trip IDs, visits with pickup_type 1 are excluded, missing pickup_type is treated as ordinary pickup, and the analysis limits events to the city stops. The daily count counts rows per stop, including boardable rows with missing or invalid departure times. A trip that revisits a stop can contribute multiple events. The route count is distinct route IDs.

The parser accepts service-day times beyond 24:00. Each peak separately uses usable departure times from 07:00 inclusive to 09:00 exclusive or 16:00 inclusive to 18:00 exclusive. The notebook pools routes, sorts departures within each stop and peak, and calculates consecutive differences in minutes. Simultaneous departures contribute a zero gap. It reports the **median** per peak, with null when a peak has fewer than two usable departures. There is no cross-window gap or gap to the window edges. Saved missing counts are 3 AM and 5 PM.

Reuse calendar and exception handling, boardability checks, time parsing, and within-window differences. For the new daily trip contract, count distinct boardable trip IDs per stop. For the new single headway field, options are to require a defined gap in both windows or to allow one window to supply the result. I recommend requiring both windows and pooling all their observed within-window gaps into one arithmetic mean, with a null if either window has fewer than two usable departures. This weights each observed gap equally. The previous median and the proposed mean answer different questions.

## Census data and joins

The saved outputs use **2020–2024 ACS 5-year data, whole census tracts**, for Washtenaw County (state 26, county 161). The main notebook also contains an exploratory 2023 ACS variable lookup. The final analysis used these 2024 variables, plus matching M-suffix margins of error.

| Table | Variables used |
| --- | --- |
| B08301 | 001E workers age 16+, 010E public transit commuters, 019E walking commuters |
| B25010 | 001E average household size |
| B01001 | 001E total population and 020E–025E plus 044E–049E for the 12 male and female age 65+ groups |

The main commuting workflow selects Ann Arbor place GEOID 2603000 and Washtenaw tracts with positive city overlap, retaining whole tract geometries for analysis. It concatenates state, county and tract codes for the attribute join to Census geometry. Stops get a left spatial join using intersects. If multiple polygons match, code keeps the lowest tract GEOID and flags the ambiguity. The saved stop table has zero unmatched tract GEOIDs, zero multiple matches, and 17 stops missing each of transit share, walking share, and household size. The cartographic displays clip tract geometry to the city while showing whole-tract rates.

The age branch attaches 2024 B01001 data to the 41 saved tract geometries by GEOID. It masks negative Census codes, requires all 12 age estimates, divides by a positive total, and combines age-bin margins of error by root-sum-of-squares before estimating a percentage margin of error. The condensed notebook includes age among the stop-join attributes. The saved primary stop CSV has no age column. Reuse the GEOID, denominator, and MOE handling after verifying the new vintage and codes against Census metadata. The tract estimates cannot substitute for requested block-group estimates.

## Bench records and match status

| Source file | Point records |
| --- | ---: |
| First Round Bench Locations.geojson | 4 |
| Second Round.geojson | 6 |
| Round 3.geojson | 6 |
| Total | 16 |

All three files are in Urbanism Club Bus Bench Locations/. Their points are longitude, latitude, and a zero third ordinate. The files omit a CRS member, so standard GeoJSON WGS 84 longitude/latitude applies. Their attributes are Name and description. They contain no GTFS stop ID. Glen/Catherine says “2 Benches,” Dexter/Maple has a “1 Bench (?)” record and a separate point in another round, Washtenaw/Stadium says “Needs one,” and six descriptions are blank. The supplied material establishes 16 location records. A physical inventory of 18 remains unverified.

The saved bench_match_audit.csv has 16 nearest-city-stop IDs and distances, plus the number of stops within 100 m and an exact-duplicate-point flag. Its nearest stop IDs are distinct and no source coordinates repeat exactly. Six audit records exceed 30 m, and the saved 100 m proximity rule flags 28 stops. The working notebook source also forces Packard/Hill to stop 676 (audit distance 136.56 m), citing earlier user confirmation. The saved CSV shows stop 676 as false and the saved metadata lacks the override, so the source and exports represent different states. The condensed notebook chooses one nearest ordinary feed stop per record with no cutoff and breaks equal-distance ties by sorted stop ID. Its submission output folder has no completed match exports.

Options for Phase 1 are an authoritative installed-bench list or explicit record-by-record confirmation of the three files. I recommend the authoritative list when available. For matching, I recommend the requested 30 m nearest-stop review, retaining the older audit distances and Packard/Hill note as evidence for manual review. A historical 100 m buffer or unrestricted nearest stop can associate a bench with the wrong boarding direction.

## CRS and reproducibility

- GTFS coordinates were assigned EPSG:4326 in longitude/latitude order. Saved tract GeoJSON declares OGC CRS84, also WGS 84 longitude/latitude. The stop CSV exports WGS 84 coordinates. The source place and tract shapefiles declare geographic NAD83, corresponding to EPSG:4269.
- The main spatial analysis projects to NAD83 / UTM zone 17N (EPSG:26917) before distance and area work. The saved GeoPackage declares 26917. This is suitable for the local analysis.
- Early display cells use Web Mercator (EPSG:3857). Treating a Web Mercator map unit as one ground meter for a scale bar overstates ground distance at Ann Arbor’s latitude. Retain UTM for distances and use WGS 84 for web exports.
- The working notebook contains a hardcoded Census credential and absolute or working-directory-dependent paths. The current shell has no CENSUS_API_KEY. Reuse the relevant logic without copying the credential. The condensed notebook already reads the key from the environment.
- The historical outputs disagree on bench logic and appear stale relative to the working notebook. Preserve the source files and treat the saved analysis as a comparison baseline.

## Remaining data contract and decisions

Phase 1 still needs verified ACS vintage and geography, Washtenaw block-group boundaries, B18101 disability availability and mutually exclusive numerator bins, B08201 zero-vehicle data, block-group B01001 and B08301, supporting MOE CSV, unmatched and zero-population reporting, three percentile-based scores and their correlations, reviewed bench flags, route geometry exports from GTFS shapes and route IDs, WGS 84 stop exports, site config and copies, and a reproducible pipeline log. Longer headways should receive higher ranks. Dependable zeroes and unavailable values need distinct handling.

For the GTFS source, options are to retain S1000302 as the pinned baseline or compare it with the current official archive and adopt the latest applicable version. I recommend comparing first and pinning whichever feed Phase 1 uses. For study extent, options are the prior Ann Arbor city boundary, all ordinary feed stops, or ordinary stops within Washtenaw County. I recommend the Washtenaw scope for county-wide ACS coverage, with a separately reported audit of stops outside the study boundary and stops inside it that fail the polygon join.

