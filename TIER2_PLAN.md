# Tier 2 implementation plan

## Phase A findings

Tier 1 is a static Leaflet site with HTML, CSS, and vanilla JavaScript. The current worktree includes the Tier 1 site and the CARTO key setup as local changes. The Phase 1 data commit is b373cc0. This review reads the current worktree and preserves it.

### Current app.js

| Area | Functions | Current behavior and state |
| --- | --- | --- |
| Startup and loading | start, loadJson, loadMapData, loadBasemap, makeMap | Loads score config, scored stops, routes, and coordinate-only benches. Basemap credentials come from the separate ignored browser config. Map and loaded data are local to startup. |
| Controls and text | buildControls, renderSources, renderLegend, element | Config supplies score labels, descriptions, help, and vintages. Selected radio and help visibility are reflected in the DOM. start owns the score-change callback. |
| Marker presentation | getColor, getRadius, stopStyle, wireMarker, createStopLayer | The map uses separate route, stop, and bench panes. createStopLayer retains marker/property pairs and the selected score key in a closure. wireMarker attaches keyboard activation when SVG paths mount. |
| Popups | formatValue, scoreRows, underlyingData, makePopup | Uses safe DOM text, shows the three scores and raw values, and has a separate coordinate-only bench branch. |
| Shared marker rendering | renderStops(scoring, key), returned by createStopLayer | start calls renderStops(stop => stop[key], key) on startup and radio changes. renderStops evaluates the supplied scoring function for each marker, updates its style and radius, and refreshes an open popup. The key also drives popup highlighting. |

There is no persistent browser storage. Current interactive state is split between native controls, the selected-score closure, and Leaflet objects. Existing data loading, styling, popup formatting, basemap handling, and attribution can be extended in place.

### Current stop schema

Both stop exports contain 1,072 WGS 84 Point features. Current properties are stop_id, stop_name, need_score, impact_score, equity_score, has_bench, pct_65_plus, pct_disability, weekday_trips, peak_headway_min, pct_zero_vehicle, and pct_transit_commute. A separate bench file contains Packard and Hill, which has no linked GTFS stop ID. Keep that feature outside stop rankings and planning.

Tier 2 needs these seven additional properties:

- pctl_pct_65_plus
- pctl_pct_disability
- pctl_weekday_trips
- pctl_peak_headway_min
- pctl_pct_zero_vehicle
- pctl_pct_transit_commute
- routes, a unique array of GTFS route_short_name values

## Phase B changes and verification

1. Extract the existing percentile calculation in 03_join_scores.py and save each input's percentile before computing the means. Preserve the existing rules: rank non-null values by increasing value, use average ranks for ties, map the endpoints to 0 and 100, use 50 for a sole non-null value, and propagate nulls. Peak headway is already in the desired direction: longer waits receive higher percentiles. Keep ranks based on the unrounded input values.
2. Add routes from stops to stop_times to trips to routes using GTFS IDs. I recommend boardable trips on the same representative weekday as the service metrics. The alternative is all scheduled boardable service in the feed, including weekend-only routes. The first option makes route filters consistent with the weekday analysis. Use an empty array if a stop has no qualifying route names and log any missing joins and labels.
3. The existing stop export rounds component scores to whole integers. Exact reconstruction requires keeping their analytical precision. I recommend exporting the unrounded means and retaining the whole-number display in Tier 1. The alternative is keeping the current export integers and verifying equality after rounding the reconstructed means, which does not meet the literal exact-mean contract. Never round the stored input percentiles to make them fit a score.
4. Rebuild in a fresh run location or preserve the previous release before promoting the regenerated stop files. Verify every score against the mean of its two percentiles using floating-point tolerance, verify null propagation, confirm longer headways receive higher percentiles, and compare the two output copies. Keep route lines, bench decisions, and map configuration stable during the data run.
5. Update README schema and the pipeline log. Report the new fields, null counts, count of empty route arrays, all properties for five actual stops, and any reconstruction mismatches. Pause for approval before website changes.

## Phase C refactors

- Replace the selected-key closure and DOM-derived state with one state object. Keep scores, mode, slider values, filters, ranked-list size, planned IDs, cost input and validation, clearing confirmation, and the open mobile panel there. Leaflet layers and DOM references are rendering handles.
- Use one update function for changes. Derive a view from state with pure helpers for weights, active score, filter eligibility, ranking, and plan summaries. Treat zero-weight components as unused in the blend. A null in a positively weighted component excludes that stop from the blend ranking. For all three sliders at zero, I recommend showing no blend and prompting for a positive weight or Reset to equal. An alternative is an explicit fallback to equal weights, which would override the chosen slider values. With two zeros, the remaining positive component carries 100 percent.
- Keep createStopLayer and its scoring callback. Extend renderStops to accept the derived visibility and plan membership as well as the active score. Reconcile mounted markers by stop ID. Keep planned stops visible when filtered out, and retain existing bench markers for context as specified. Represent a planned stop with a dashed outline while preserving its score fill. Keep route, stop, and bench panes in their current order.
- Extend the popup builder with blend, drivers, and the planner action. Keep all three component rows and the existing underlying data. Use config for readouts, driver phrases, percentile explanations, labels, thresholds, and defaults. Rank explanatory contributions by percentile within each group and use weighted contributions when choosing the top two blend drivers. Omit bars for nulls. Keep the coordinate-only bench popup and its detour note.
- Add a ranked list derived from the same filtered view, ordered by active score, then Impact descending and stop ID ascending. Connect focus and hover to the existing marker handle and selection to Leaflet pan, zoom, and popup. Render the planner from the same state with a 50-stop cap, blank starting cost, positive-only validation, inline clear confirmation, and component averages with contributing counts.
- Add collapsible Scores, Filters, Ranked stops, and Plan sections with a single open sheet on phones. Preserve keyboard focus across renders, use an aria-live result summary, and coalesce fast slider updates via requestAnimationFrame. Verify with the full dataset, including null scores, two zero weights, invalid costs, a filtered planned stop, an empty ranking, and fast phone-width slider drags.

## Decisions to confirm

1. Export exact means as the underlying component scores and keep whole numbers in the UI, or retain integer scores in the data and compare after rounding? Recommended: exact underlying means.
2. Should the route filter reflect weekday boardable service or all scheduled boardable service in the feed? Recommended: the same weekday used for scoring.
3. For three zero sliders, show no blended score until a weight becomes positive, or explicitly fall back to equal weights? Recommended: show no blended score.

