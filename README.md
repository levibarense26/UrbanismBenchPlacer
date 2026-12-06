# Michigan Urbanism Bench Placement Map

An interactive map for the University of Michigan's Michigan Urbanism club. It compares TheRide stops by Need, Impact, and Equity and shows the data behind each score. Bench markers reflect the club's approved inventory. The project was developed for URP 535, Urban Informatics.

## Files

| Path | Contents |
| --- | --- |
| `PHASE0_FINDINGS.md` | Audit of the previous assignment |
| `pipeline/` | Numbered Python scripts, settings, and pinned direct dependencies |
| `data/raw/` | Local inputs and intermediate files, ignored by Git |
| `data/` | Final geographic data, Census estimates and margins of error, bench reviews, and pipeline log |
| `site/` | Static HTML, CSS, JavaScript, and the published data copies in `site/data/` |

## Preview the website

Set `CARTO_BASEMAPS_API_KEY` in the root `.env` (the existing name `CARTO_API_KEY` also works), then run `python pipeline/configure_carto.py` from the project root. Use a key issued specifically for [CARTO Basemaps](https://carto.com/basemaps/apikey/). The script writes `site/data/carto.local.json`, which Git ignores. Browsers can read this file and see the key in requests to CARTO. A separate Census or CARTO Workspace credential belongs outside the public site.

From the project root in PowerShell:

```powershell
Set-Location site
python -m http.server 8000 --bind 127.0.0.1
```

Open [the local map](http://127.0.0.1:8000). You can substitute `& 'C:\dev\bench-map-venv\Scripts\python.exe'` for `python`. The browser needs internet access for the Leaflet CDN and CARTO tiles; the stop, route, bench, and config files are served locally.

## Run the pipeline

Use Python 3.12 and keep the virtual environment outside the OneDrive project. The existing environment is at `C:\dev\bench-map-venv`.

```powershell
& 'C:\dev\bench-map-venv\Scripts\Activate.ps1'
python -m pip install -r pipeline/requirements.txt
```

Set `CENSUS_API_KEY` in PowerShell or add `CENSUS_API_KEY=your-key` to the Git-ignored root `.env`. The ACS script reads it into the process environment. The website only uses exported files.

Inputs for the current release are the official TheRide S1000304 feed unpacked to `data/raw/gtfs_S1000304/`, the 2024 Michigan Census cartographic block-group archive `cb_2024_26_bg_500k.zip` in `data/raw/`, and the three original club GeoJSON layers in `data/raw/benches/`. [TheRide GTFS source](https://www.theride.org/business/software-developers) · [Census boundary files](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html)

From the project root, run in this order:

1. `python pipeline/01_gtfs_stops.py data/raw/gtfs_S1000304 2026-12-01 data/raw/gtfs_weekday_stops.csv` calculates weekday service and headways.
2. `python pipeline/02_acs.py` downloads the configured ACS estimates and margins of error and verifies codes against Census metadata.
3. `python pipeline/03_join_scores.py` joins stops to Census geography, calculates all scores, and appends null and correlation summaries to the pipeline log.
4. `python pipeline/04_benches.py data/raw/gtfs_weekday_stops.csv` writes the nearest-stop review. Before exporting, review it and update `data/bench_matches_approved.csv` using the verified GTFS IDs, retaining manual overrides and active coordinate-only benches.
5. `python pipeline/05_export.py` writes the geographic outputs, the browser copies, and the site config.

Scripts protect existing output files. Archive the current outputs outside the paths listed above before a rerun, keep the approved inventory as a review input, and compare the new output with the previous release before publishing. Preserve the raw estimate and MOE columns for every vintage. The current supporting CSV in `data/` consolidates those fields with geography, GEOID, table codes, and vintage.

## Read the scores and data

Each input receives an ascending percentile rank across stops with data, with average ranks for ties. Need and Equity average two input percentiles. Impact percentile-ranks weekday trips multiplied by the average peak headway. A score is null when either input is unavailable. Scheduled departures are a proxy for service use, and the product is not a count of boardings or actual wait minutes. Disability uses tract-level ACS B18101; the other ACS fields use block groups. The site reports relative rankings. ACS margins of error are available for analysis in `data/acs_estimates_moe.csv`.

### Stop feature properties

`stops.geojson` is a WGS 84 Point FeatureCollection with longitude followed by latitude.

| Property | Meaning |
| --- | --- |
| `stop_id`, `stop_name` | TheRide GTFS identifier and display name |
| `need_score`, `impact_score`, `equity_score` | Full-precision scores from 0 to 100, or null. Displayed as whole numbers on the map. |
| `has_bench` | Boolean indicating a bench assigned to this GTFS stop |
| `pct_65_plus` | Percent of residents age 65 or older (ACS B01001) |
| `pct_disability` | Percent of the civilian noninstitutionalized population with a disability (ACS B18101) |
| `weekday_trips` | Distinct weekday trips that allow boarding |
| `peak_headway_min` | Mean consecutive departure gap during the two peak periods, in minutes |
| `pct_zero_vehicle` | Percent of occupied households without a vehicle (ACS B25044) |
| `pct_transit_commute` | Percent of workers age 16 or older commuting by public transit (ACS B08301) |

| `pctl_pct_65_plus`, `pctl_pct_disability`, `pctl_weekday_trips`, `pctl_peak_headway_min`, `pctl_pct_zero_vehicle`, `pctl_pct_transit_commute` | Input percentiles from 0 to 100, or null. Ranks use unrounded raw inputs, with longer wait times ranking higher. |
| `impact_trip_gap_product` | Unrounded weekday trips multiplied by mean peak headway, or null. Impact is its percentile rank. |
| `routes` | Unique TheRide route short names for boardable trips on the scoring weekday. An empty array means no qualifying routes. |

Percentages are rounded to one decimal. Route features are MultiLineStrings with `route_id` and `route_short_name`. The separate `benches_unlinked.geojson` contains active benches without a GTFS ID, including Packard and Hill during the detour.

## Refresh the data

- **TheRide:** Download the official archive, check `feed_info.txt`, and unpack it under a versioned folder. Select a representative nonholiday weekday using both calendar files. Update the feed directory and service date used by `05_export.py`, rerun the pipeline, and reconcile the approved inventory against the new stop IDs.
- **ACS:** Check the latest five-year vintage, update `ACS_YEAR` in `pipeline/settings.py`, and download matching Michigan block-group boundaries. Recheck the table labels, availability, and geographies. Confirm that the definitions and geography labels in `05_export.py` agree with the resulting files. [ACS API catalog](https://www.census.gov/data/developers/data-sets/acs-5year.html)
- Review out-of-range and duplicate bench matches, missing joins, null counts, and correlations above 0.8. Verify the exported map and record decisions in `data/pipeline_log.md`.

## Deploy to Vercel

After committing and pushing the desired website version, import the GitHub repository into Vercel. Set **Root Directory** to `site`, **Framework Preset** to **Other**, leave the build command blank, and serve `.` as the output directory. The static deployment needs no Census API key. To enable the basemap, include the generated `data/carto.local.json` in the deployed static files. A Git-only deploy excludes the local config, so arrange for the deployment to supply it or include it in a direct static upload. Use only the public basemap key in that file. [Vercel build settings](https://vercel.com/docs/builds/configure-a-build)



## Tier 2 decision tools

- **Scores** switches between a single score and a weighted blend. Each slider starts at 33 and shares are normalized. Whole-number shares use largest-remainder rounding so the display adds to 100 whenever any weight is positive. An unavailable component with a positive share makes that stop's blend unavailable. With all weights at zero, the ranking is empty.
- **Ranked stops** shows the highest 10, 20, or 50 eligible stops. Select one to zoom and open its popup. Ties use unrounded Impact descending, then stop ID ascending. Popups show the component scores, raw inputs, and what drives the active ranking.
- **Existing amenities** remain visible on the map. Stops with recorded benches or shelters are excluded from ranking and the bench plan.
- **Bench plan** holds up to 50 stops and clears on reload. The cost starts blank and uses the positive number entered by the user. Plan averages and averages across the full mapped stop set display their non-null counts.

### Edit the decision text and settings

The browser reads `tier2`, `blendReadouts`, and `driverPhrases` from `site/data/config.json`. `tier2` contains panel titles, UI text, the list sizes and plan limit, and scoring display thresholds. `blendReadouts` contains the weight explanations. `driverPhrases` has high and low phrases for each raw field. Keep named placeholders such as `{count}`, `{value}`, and `{phrases}` intact when editing copy.

Maintain the same three keys in `pipeline/tier2_config.json`, the canonical template merged by the exporter. For a copy-only edit, apply the same change to both files so it appears immediately and survives a data refresh.

### OpenStreetMap bench evidence

`data/osm_bench_review.csv` contains all candidate pairs. `data/osm_benches_approved.csv` supplies approved TheRide IDs to the exporter separately from the club inventory. Direct matches have a matching OSM reference on a nearby transit feature with bench=yes. Proximity-only matches are within 10 meters. `bench_source` is club, osm_direct, osm_proximity, or null. Both OSM categories count toward has_bench and the ranking exclusion. Re-audit against the current feed before reusing OSM IDs. [OpenStreetMap contributors and license](https://www.openstreetmap.org/copyright)

Shelters are audited separately in `data/osm_shelter_review.csv` and approved in `data/osm_shelters_approved.csv`. `osm_shelter_source` records direct or proximity shelter evidence. The legacy `has_bench` flag now covers the union of benches and shelters for ranking and planning. A shelter may lack seating. Thick black rings with white fills show Michigan Urbanism benches. White diamonds show OSM bench or shelter evidence. Thin hollow gray circles mark missing scores.

The `impactMethod` config key provides the product field, label, units, and popup explanation. The `footer` key supplies the schedule and ACS date templates. Maintain these keys in `pipeline/tier2_config.json` and copy their changes to `site/data/config.json` for immediate preview. The feed identifier remains in `data_vintage.gtfs_version` for reproducibility.

## Editing the About panel

In `site/data/config.json`, edit the `aboutPanel` object. Use `buttonLabel` for the header button, `title` for the drawer title, and `heading` and `body` for each of the three entries in `sections`. Separate paragraphs in the JSON string with two escaped newlines (`\n\n`). The panel renders plain text with optional paired double asterisks for bold emphasis. Edit `usageGuide` in the same config to change the instructions below the page title. An empty `body` displays only the heading.

Club members can update this copy without touching JavaScript. Keep the same `aboutPanel` object in `pipeline/tier2_config.json` so copy edits survive the next data export.
