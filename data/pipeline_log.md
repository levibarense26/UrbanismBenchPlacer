# Bench placement data pipeline log

## Phase 1 start

Validated the GTFS calculations against the previous assignment's local AAATA feed S1000302 on October 27, 2026. This is a verification baseline. The production feed version, service date, and study area are pending. The script processed all 1,060 ordinary stops in the historical feed before any study-area filter. It counts distinct boardable trip IDs per stop. Visits with pickup_type 1 are excluded. Unusable departure times are counted separately and excluded from gap calculations. Active frequency-based trips cause the script to stop for review.

The AM peak is 07:00–09:00 and the PM peak is 16:00–18:00, local GTFS service time. Each window includes its start and excludes its end. Intermediate output keeps the departure count and sum of consecutive gaps for each window. A sum of zero with fewer than two departures represents no observed gaps. The final peak headway remains pending the window aggregation decision.

Bench matching defaults to 30 meters in settings. Confirm the installed-bench inventory and review the match CSV before creating has_bench. ACS retrieval is pending a Census API key and vintage verification. No final stop, route, or score outputs exist yet.


## Selected inputs

- S1000304 is the official TheRide download selected for production. The feed and its base calendar span 2026-11-15 through 2027-01-23. All 1,072 ordinary stops enter the ranking population. The archived S1000302 counts above are for verification.
- Tuesday 2026-12-01 was selected as a representative weekday in the official feed. Service 3 is active. The calendar exception removes service 4 that day, as it does on ordinary weekdays around the selected date. December 1 is outside the holiday schedule. Use the arithmetic mean of observed consecutive gaps pooled across both peak windows, with null if either window has fewer than two usable departures.
- 2020–2024 ACS 5-year is the latest available vintage as of 2026-12-04. Metadata verified the selected estimate and MOE codes. B01001, B08201, and B08301 each returned 308 Washtenaw block groups. B18101 did not return usable block-group totals, so disability uses 107 tract records and the 12 mutually exclusive age/sex disability estimates. The denominator is the total civilian noninstitutionalized population.
- The spatial join uses 2024 Michigan 1:500,000 Census cartographic block groups filtered to Washtenaw. These generalized polygons may miss points near boundaries. Stops with no unique Washtenaw polygon remain eligible for the GTFS-based impact score. Disability tract IDs are the first 11 characters of matched block-group GEOIDs.
- ACS estimates and individual variable MOEs are retained in data/acs_estimates_moe.csv. Negative Census codes are recorded as blanks. ACS uncertainty is not incorporated in the rank. The map will show estimates only.
- The club confirmed 16 bench location records. Bench IDs use round and source row number. Distances use NAD83 / UTM zone 17N (EPSG:26917). The review threshold is 30 meters, ties within one micrometer are reported, and no manual override is applied before review.

## Stop join and scores

- Stop rows: 1072
- Stops without a unique Washtenaw polygon: none
- Stops on multiple polygons, left unassigned: none
- Zero-population block groups: 261614005001, 261614006003, 261614025002, 261614026012, 261614036005, 261614043001, 261614055002, 261614127003, 261614143002, 261614145004, 261614470003, 261614550006, 261619802001, 261619804001
- Each input uses ascending average-tie ranks rescaled from 0 to 100. Longer headways rank higher. A sole non-null value ranks at 50.
- Scores are null if either input is null. Correlations use pairwise complete rows.

Null counts

```
stop_id                   0
stop_name                 0
weekday_trips             0
peak_headway_min          6
GEOID                     0
pct_65_plus              54
pct_disability           54
pct_zero_vehicle       1072
pct_transit_commute      72
need_score               54
impact_score              6
equity_score           1072
```

Pearson correlation

```
              need_score  impact_score  equity_score
need_score         1.000         0.002           NaN
impact_score       0.002         1.000           NaN
equity_score         NaN           NaN           NaN
```

- Pairs above 0.8: none

## Bench review and ACS availability issue

- The 16 confirmed bench records produce 11 unique proposed matches within 30 m and 5 outside the threshold. The review CSV includes nearest candidate IDs and distances for the out-of-range records. There were no ties or repeated target stop IDs. No has_bench values have been finalized.
- The API returned 308 B08201 block-group geography rows, but all four requested estimate and MOE columns were blank. The initial scoring run therefore has 1,072 null vehicle shares and 1,072 null equity scores. Equity correlations are undefined pending a decision about the vehicle measure. The previous note records row availability only.
- The scoring run matched 1,072 stops to unique Washtenaw polygons. Both the GTFS and point-in-polygon joins retained the complete ordinary-stop list.

## Bench approvals

The user approved all 16 bench assignments, including five manual overrides beyond 30 m. The approved list preserves the original match, distances, candidate IDs and flags. All 16 assigned stop IDs are distinct.

## B25044 vehicle measure

User approved B25044. The Census API returned 308 block groups. Sum owner and renter households with no vehicle (003E, 010E) and divide by all occupied households (001E). Save matching MOEs in the supporting CSV. The following scoring run supersedes the provisional B08201 results.

## Stop join and scores

- Stop rows: 1072
- Stops without a unique Washtenaw polygon: none
- Stops on multiple polygons, left unassigned: none
- Zero-population block groups: 261614005001, 261614006003, 261614025002, 261614026012, 261614036005, 261614043001, 261614055002, 261614127003, 261614143002, 261614145004, 261614470003, 261614550006, 261619802001, 261619804001
- Each input uses ascending average-tie ranks rescaled from 0 to 100. Longer headways rank higher. A sole non-null value ranks at 50.
- Scores are null if either input is null. Correlations use pairwise complete rows.

Null counts

```
stop_id                 0
stop_name               0
weekday_trips           0
peak_headway_min        6
GEOID                   0
pct_65_plus            54
pct_disability         54
pct_zero_vehicle       57
pct_transit_commute    72
need_score             54
impact_score            6
equity_score           72
```

Pearson correlation

```
              need_score  impact_score  equity_score
need_score         1.000         0.002        -0.207
impact_score       0.002         1.000        -0.020
equity_score      -0.207        -0.020         1.000
```

- Pairs above 0.8: none

## Verified final exports

The data and site GeoJSON copies are identical. The exports contain 1,072 WGS 84 point features, 30 route MultiLineStrings built from GTFS shapes across the feed, and 16 true bench markers from the approved list. has_bench has zero nulls. Scores are rounded to whole numbers at export and percentages to one decimal. The config center and zoom are derived from the stop extent.

## Round 1 bench amendments

The user's public stop codes were resolved against GTFS stops.txt. R1_01 now maps from code 1222 to stop ID 84 (Plymouth + Murfin), R1_02 from code 373 to ID 576 (NB Washtenaw + Hill), and R1_04 from code 1936 to ID 398 (Dexter + Aldi). R1_03 is inactive during the detour and its former assignment to 676 was cleared. The original match review remains the historical distance audit. Both stop exports contain 15 active bench flags, with scores unchanged.

## Full club bench inventory amendment

The supplied numbers are TheRide public stop codes resolved to GTFS stop IDs against S1000304. The approved inventory now retains the verified stop names, counts, and the separately reported primary University of Michigan service at M309 for the two Glen + Catherine benches. M309 is outside this TheRide feed. R1_03 remains inactive during the detour. The two exports contain 15 marked TheRide stops representing 16 active benches. The Round 2 Packard + Bellwood flag moved from ID 607 to ID 654. All non-bench stop properties and geometries were verified unchanged.

## Packard and Hill detour amendment

R1_03 is an active bench at Packard and Hill. User-supplied latitude is 42.272064 and longitude is -83.741748. Stop ID is missing due to the detour. A separate WGS 84 bench point is provided in benches_unlinked.geojson for the site to render independently of scored TheRide stops. The inventory has 17 active benches at 16 locations, including the two benches at Glen + Catherine.
## Stop join and scores

- Stop rows: 1072
- Stops without a unique Washtenaw polygon: none
- Stops on multiple polygons, left unassigned: none
- Zero-population block groups: 261614005001, 261614006003, 261614025002, 261614026012, 261614036005, 261614043001, 261614055002, 261614127003, 261614143002, 261614145004, 261614470003, 261614550006, 261619802001, 261619804001
- Each input uses ascending average-tie ranks rescaled from 0 to 100. Longer headways rank higher. A sole non-null value ranks at 50.
- Scores are null if either input is null. Correlations use pairwise complete rows.

Null counts

```
stop_id                      0
stop_name                    0
weekday_trips                0
peak_headway_min             6
routes                       0
GEOID                        0
pct_65_plus                 54
pct_disability              54
pct_zero_vehicle            57
pct_transit_commute         72
pctl_pct_65_plus            54
pctl_pct_disability         54
need_score                  54
pctl_weekday_trips           0
pctl_peak_headway_min        6
impact_score                 6
pctl_pct_zero_vehicle       57
pctl_pct_transit_commute    72
equity_score                72
```

Pearson correlation

```
              need_score  impact_score  equity_score
need_score         1.000         0.002        -0.207
impact_score       0.002         1.000        -0.020
equity_score      -0.207        -0.020         1.000
```

- Pairs above 0.8: none

## Tier 2 Phase B stop fields

Percentiles use full-precision source values, ascending average-tie ranks, and null propagation. Longer peak waits receive higher percentiles. The component scores export their exact means and the Tier 1 popup rounds them for display. Recomputed 3,216 stop-score slots with 0 mismatches, including nulls. Routes are distinct short names from boardable trips active in S1000304 on 2026-12-01 (service 3). No boardable stop-trip pairs lacked a route name. Null counts: pctl_pct_65_plus 54, pctl_pct_disability 54, pctl_weekday_trips 0, pctl_peak_headway_min 6, pctl_pct_zero_vehicle 57, pctl_pct_transit_commute 72, routes 0. Empty route arrays: 0. The two stop exports are byte-identical. Stop geometries, source values and bench assignments were verified against Tier 1.

## OpenStreetMap bench audit

Overpass snapshot timestamp 2026-12-06T15:53:36Z, source https://overpass-api.de/api/interpreter, SHA-256 57207192ad240a446734509eae3e13c1842bdf3b7345e74f9f3b177f0185cc0f. The saved JSON includes the query and full response. The query covers the stop bounding box with 0.001 degrees of padding. It retrieves standalone amenity=bench and bench=yes on bus stops, platforms, stop positions, or bus stations. Paths and relations use Overpass centers for proximity review. Distances are measured in EPSG:26917 with the existing 30 m threshold. The CSV includes every candidate pair, OSM links, reference tags, distance, and candidate count. A direct candidate requires bench=yes on a transit feature and an exact match between an OSM reference and the GTFS public stop code within 30 m. Standalone benches or transit features without a matching reference require location review. The snapshot contains 848 features. There are 111 candidate pairs for 85 distinct TheRide stops. 34 stops have new direct reference evidence, 0 already have a club bench, and 50 additional stops have proximity evidence only. No new flags have been applied. Missing OSM evidence is unknown and does not exclude a stop. Map data (c) OpenStreetMap contributors, ODbL.

## Applied OpenStreetMap bench evidence

User approved direct transit reference matches within the audit radius and proximity evidence within 10 m. Select direct evidence first, then the nearest qualifying OSM feature for each stop. The club flag takes precedence where both sources occur. Added 34 direct and 23 proximity-only TheRide flags. There are now 72 TheRide stops flagged and one coordinate-only club marker. The raw audit and separate approved CSV preserve source links. Scores, routes, stop geometry and the club inventory were verified unchanged.

## OpenStreetMap shelter evidence

Snapshot 2026-12-05T21:22:02Z from https://ovp.dresel.systems/api-na/interpreter. Reviewed amenity=shelter and transit shelter=yes or shelter=separate. Accepted direct references within 30 m and proximity within 10 m, excluding standalone shelters explicitly typed for another purpose. Proximity uses the reported point or the Overpass center for ways and relations. A shelter tag does not establish that seating exists. Approved 57 shelter stops, including 15 new exclusions ({'osm_shelter_proximity': 9, 'osm_shelter_direct': 6}). The exports flag 87 TheRide stops. Club benches are navy and OSM benches and shelters are white.
## Stop join and scores

- Stop rows: 1072
- Stops without a unique Washtenaw polygon: none
- Stops on multiple polygons, left unassigned: none
- Zero-population block groups: 261614005001, 261614006003, 261614025002, 261614026012, 261614036005, 261614043001, 261614055002, 261614127003, 261614143002, 261614145004, 261614470003, 261614550006, 261619802001, 261619804001
- Each input uses ascending average-tie ranks rescaled from 0 to 100. Longer headways rank higher. A sole non-null value ranks at 50.
- Need and Equity average two input percentiles. Impact is the percentile of weekday trips times mean peak headway. Scores are null if either input is null. Correlations use pairwise complete rows.

Null counts

```
stop_id                      0
stop_name                    0
weekday_trips                0
peak_headway_min             6
routes                       0
GEOID                        0
pct_65_plus                 54
pct_disability              54
pct_zero_vehicle            57
pct_transit_commute         72
pctl_pct_65_plus            54
pctl_pct_disability         54
need_score                  54
pctl_weekday_trips           0
pctl_peak_headway_min        6
pctl_pct_zero_vehicle       57
pctl_pct_transit_commute    72
equity_score                72
impact_trip_gap_product      6
impact_score                 6
```

Pearson correlation

```
              need_score  impact_score  equity_score
need_score         1.000         0.132        -0.207
impact_score       0.132         1.000        -0.142
equity_score      -0.207        -0.142         1.000
```

- Pairs above 0.8: none

## Impact product adopted

User selected option A from impact_diagnosis.md. Impact is the ascending percentile of weekday boardable trips multiplied by mean peak headway, using average ranks for ties and only stops with both inputs. The product is a scheduled-service heuristic. Trips are a proxy for ridership. The product does not estimate actual rider waiting time. The original raw-input percentiles remain available as context.

n=1066; null=6; min=0.000; max=100.000; mean=50.000; median=49.906; population SD=28.571.

Counts for 0 to <10, 10 to <20, through 90 to 100: 101, 112, 107, 106, 166, 39, 24, 293, 11, 107.

Exact ties involve 714 stops in 43 groups. Largest exact tie: 293. Zero reconstruction mismatches across all 3,216 component score slots, including nulls. Amenity flags, routes, raw values, input percentiles, Need, and Equity were verified against the prior export. Both stop copies are byte-identical.

### Top ten places without a recorded bench or shelter

| Rank | Stop ID | Stop name | Impact |
| ---: | ---: | --- | ---: |
| 1 | 428 | SB Green + Plymouth | 100.000 |
| 2 | 480 | NB Green + Plymouth Green Mall | 99.906 |
| 3 | 175 | Packard + Bergen | 99.155 |
| 4 | 622 | EB Packard + Grant | 99.155 |
| 5 | 623 | EB Packard + Oakdale | 99.155 |
| 6 | 624 | EB Packard + Deake | 99.155 |
| 7 | 625 | EB Packard + Foster | 99.155 |
| 8 | 627 | EB Packard + Clubview | 99.155 |
| 9 | 628 | EB Packard + Edison | 99.155 |
| 10 | 630 | EB Packard + Kewanee | 99.155 |
