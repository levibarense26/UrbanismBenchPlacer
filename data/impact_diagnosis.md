# Impact score diagnosis

This analysis uses the current local map export, which is byte-identical to the pipeline export. All 1,072 ordinary stops in TheRide feed S1000304 are included in the diagnostics. Peak-window checks use the saved December 1, 2026 GTFS run. Candidate top tens are shown both regionwide and with the default bench/shelter exclusion. There is no ridership data in these comparisons.

## Existing score and component distributions

Current Impact averages the weekday trip and peak headway percentiles with equal weight. Longer headways rank higher. Nulls are excluded from summaries, decimal displays use three places, and standard deviation describes the entire exported stop population.

| Series | Valid | Null | Min | Max | Mean | Median | SD (population) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Current Impact | 1066 | 6 | 5.304 | 68.254 | 50.077 | 50.981 | 7.437 |
| Weekday trips percentile | 1072 | 0 | 0.000 | 100.000 | 50.000 | 36.508 | 28.465 |
| Peak headway percentile | 1066 | 6 | 0.000 | 100.000 | 50.000 | 72.207 | 26.894 |

| Series | 0 to <10 | 10 to <20 | 20 to <30 | 30 to <40 | 40 to <50 | 50 to <60 | 60 to <70 | 70 to <80 | 80 to <90 | 90 to 100 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Current Impact | 1 | 1 | 20 | 65 | 367 | 538 | 74 | 0 | 0 | 0 |
| Weekday trips percentile | 112 | 117 | 0 | 325 | 0 | 88 | 109 | 88 | 121 | 112 |
| Peak headway percentile | 107 | 106 | 94 | 119 | 71 | 0 | 0 | 545 | 0 | 24 |

## Correlations

| Pair | Pearson r | Stops |
| --- | ---: | ---: |
| weekday_trips and peak_headway_min | -0.779044 | 1066 |
| pctl_weekday_trips and pctl_peak_headway_min | -0.856560 | 1066 |
| need_score and impact_score | 0.002201 | 1012 |
| need_score and equity_score | -0.207376 | 1000 |
| impact_score and equity_score | -0.019861 | 994 |

The current map's default eligible top ten displays these whole numbers: 68, 68, 68, 68, 68, 68, 68, 68, 68, 68. The list sorts by the underlying full-precision score. The color scale spans 0 to 100, so a narrow Impact range uses a small part of it.

## Exact ties and display ties

| Definition | Stops tied exactly | Exact tie groups | Largest exact group | Distinct exact scores | Stops tied at display precision | Largest display tie |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Current Impact | 714 | 46 | 293 | 398 | 1063 | 306 |
| A. Trips x mean peak headway | 714 | 43 | 293 | 395 | 1066 | 293 |
| B. Sum of observed peak gaps | 802 | 50 | 555 | 314 | 1066 | 555 |
| C. Trips among longer-wait stops | 24 | 3 | 17 | 3 | 24 | 17 |

An exact tie requires identical exported numbers. Display ties use the browser's whole-number rounding. Candidate ranking tables use the existing full-precision Impact score as a secondary key for this comparison, then ascending numeric stop ID. If a candidate becomes Impact, the second key is identical to the primary key in Impact-only mode, so stop ID resolves exact ties.

### Current Impact top ten with the default amenity filter

| Rank | Stop ID | Stop name | Weekday trips | Peak gap (min) | Score | Bench/shelter | Candidate raw value |
| ---: | --- | --- | ---: | ---: | ---: | --- | ---: |
| 1 | 879 | Maple + Jackson | 31 | 31.008 | 68.254 | No |  |
| 2 | 364 | Maple + Maple Village | 31 | 31.000 | 68.207 | No |  |
| 3 | 778 | Platt + Lookout | 31 | 30.947 | 68.160 | No |  |
| 4 | 1516 | Stadium + Arbordale | 31 | 30.944 | 68.113 | No |  |
| 5 | 776 | Huron Pkwy + Platt | 31 | 30.939 | 68.066 | No |  |
| 6 | 753 | Stadium + Federal | 31 | 30.936 | 68.019 | No |  |
| 7 | 423 | S - Huron River at Schooner Cove | 31 | 30.650 | 67.972 | No |  |
| 8 | 434 | S - Huron River east of High Ridge | 31 | 30.550 | 67.925 | No |  |
| 9 | 433 | S - Huron River east of Lakecrest | 31 | 30.433 | 67.831 | No |  |
| 10 | 771 | Huron Pkwy + Boulder | 31 | 30.250 | 67.503 | No |  |

## Missing headways

6 stops lack a headway. Both the AM window (07:00 to 09:00) and PM window (16:00 to 18:00) need at least two scheduled boardable departures with usable times. All six stops have null Impact.

| Stop ID | Stop name | AM usable departures | PM usable departures | Reason | Current Impact |
| --- | --- | ---: | ---: | --- | --- |
| 185 | Rudolf Steiner School | 1 | 0 | AM: one usable departure, PM: no usable departures | null |
| 397 | Maple + Foss | 2 | 0 | PM: no usable departures | null |
| 745 | Eisenhower +  Industrial | 0 | 0 | AM: no usable departures, PM: no usable departures | null |
| 1107 | State St Commuter Lot | 14 | 0 | PM: no usable departures | null |
| 1111 | State + UM Tenni & Gymnastics | 13 | 0 | PM: no usable departures | null |
| 1132 | State + Oakbrook | 0 | 9 | AM: no usable departures | null |

## Candidate distributions

| Series | Valid | Null | Min | Max | Mean | Median | SD (population) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A. Trips x mean peak headway | 1066 | 6 | 0.000 | 100.000 | 50.000 | 49.906 | 28.571 |
| B. Sum of observed peak gaps | 1066 | 6 | 0.000 | 100.000 | 50.000 | 29.296 | 26.776 |
| C. Trips among longer-wait stops | 24 | 1048 | 4.348 | 65.217 | 50.000 | 65.217 | 24.061 |

| Series | 0 to <10 | 10 to <20 | 20 to <30 | 30 to <40 | 40 to <50 | 50 to <60 | 60 to <70 | 70 to <80 | 80 to <90 | 90 to 100 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A. Trips x mean peak headway | 101 | 112 | 107 | 106 | 166 | 39 | 24 | 293 | 11 | 107 |
| B. Sum of observed peak gaps | 35 | 0 | 555 | 0 | 0 | 49 | 107 | 106 | 106 | 108 |
| C. Trips among longer-wait stops | 3 | 4 | 0 | 0 | 0 | 0 | 17 | 0 | 0 | 0 |

### A. Trips x mean peak headway

Prioritizes stops where frequent service and longer gaps coincide, so a bench can serve more scheduled departures while helping people during longer waits.

Weekday boardable trips times mean peak headway (trip-minutes), then an ascending percentile among all stops with both inputs.

#### Top ten across all stops

| Rank | Stop ID | Stop name | Weekday trips | Peak gap (min) | Score | Bench/shelter | Candidate raw value |
| ---: | --- | --- | ---: | ---: | ---: | --- | ---: |
| 1 | 428 | SB Green + Plymouth | 41 | 30.000 | 100.000 | No | 1230.000 |
| 2 | 480 | NB Green + Plymouth Green Mall | 37 | 30.000 | 99.906 | No | 1110.000 |
| 3 | 175 | Packard + Bergen | 36 | 30.000 | 99.155 | No | 1080.000 |
| 4 | 622 | EB Packard + Grant | 36 | 30.000 | 99.155 | No | 1080.000 |
| 5 | 623 | EB Packard + Oakdale | 36 | 30.000 | 99.155 | No | 1080.000 |
| 6 | 624 | EB Packard + Deake | 36 | 30.000 | 99.155 | No | 1080.000 |
| 7 | 625 | EB Packard + Foster | 36 | 30.000 | 99.155 | No | 1080.000 |
| 8 | 626 | EB Packard + Golfside | 36 | 30.000 | 99.155 | Yes | 1080.000 |
| 9 | 627 | EB Packard + Clubview | 36 | 30.000 | 99.155 | No | 1080.000 |
| 10 | 628 | EB Packard + Edison | 36 | 30.000 | 99.155 | No | 1080.000 |

#### Top ten with the default amenity filter

| Rank | Stop ID | Stop name | Weekday trips | Peak gap (min) | Score | Bench/shelter | Candidate raw value |
| ---: | --- | --- | ---: | ---: | ---: | --- | ---: |
| 1 | 428 | SB Green + Plymouth | 41 | 30.000 | 100.000 | No | 1230.000 |
| 2 | 480 | NB Green + Plymouth Green Mall | 37 | 30.000 | 99.906 | No | 1110.000 |
| 3 | 175 | Packard + Bergen | 36 | 30.000 | 99.155 | No | 1080.000 |
| 4 | 622 | EB Packard + Grant | 36 | 30.000 | 99.155 | No | 1080.000 |
| 5 | 623 | EB Packard + Oakdale | 36 | 30.000 | 99.155 | No | 1080.000 |
| 6 | 624 | EB Packard + Deake | 36 | 30.000 | 99.155 | No | 1080.000 |
| 7 | 625 | EB Packard + Foster | 36 | 30.000 | 99.155 | No | 1080.000 |
| 8 | 627 | EB Packard + Clubview | 36 | 30.000 | 99.155 | No | 1080.000 |
| 9 | 628 | EB Packard + Edison | 36 | 30.000 | 99.155 | No | 1080.000 |
| 10 | 630 | EB Packard + Kewanee | 36 | 30.000 | 99.155 | No | 1080.000 |

### B. Sum of observed peak gaps

Prioritizes stops with more scheduled minutes between departures during the peaks, a measure of the span of service across which seating might be useful.

Sum consecutive within-window gaps across both peaks in minutes, then rank ascending. This equals first-to-last departure span in the AM plus first-to-last span in the PM, and excludes window-edge waiting.

#### Top ten across all stops

| Rank | Stop ID | Stop name | Weekday trips | Peak gap (min) | Score | Bench/shelter | Candidate raw value |
| ---: | --- | --- | ---: | ---: | ---: | --- | ---: |
| 1 | 78 | S - Huron  east of Ingalls | 228 | 3.466 | 100.000 | No | 235.667 |
| 2 | 83 | Plymouth + Barton | 89 | 10.691 | 99.906 | Yes | 235.200 |
| 3 | 79 | Ann + Zina Pitcher | 118 | 5.341 | 99.812 | No | 235.017 |
| 4 | 562 | WB Washtenaw + Glencoe Hills | 143 | 5.206 | 99.718 | No | 234.267 |
| 5 | 560 | WB Washtenaw + 4825 Washtenaw | 111 | 6.507 | 99.624 | No | 234.250 |
| 6 | 561 | WB Washtenaw + Glencoe Crossing | 111 | 6.501 | 99.531 | No | 234.033 |
| 7 | 563 | WB Washtenaw + Crystal | 143 | 5.200 | 99.437 | No | 234.017 |
| 8 | 1108 | SU + Tappan | 71 | 10.636 | 99.343 | Yes | 234.000 |
| 9 | 344 | Huron + State | 228 | 3.439 | 99.249 | No | 233.867 |
| 10 | 612 | SB Carpenter + Miles of Golf | 54 | 16.700 | 99.155 | No | 233.800 |

#### Top ten with the default amenity filter

| Rank | Stop ID | Stop name | Weekday trips | Peak gap (min) | Score | Bench/shelter | Candidate raw value |
| ---: | --- | --- | ---: | ---: | ---: | --- | ---: |
| 1 | 78 | S - Huron  east of Ingalls | 228 | 3.466 | 100.000 | No | 235.667 |
| 2 | 79 | Ann + Zina Pitcher | 118 | 5.341 | 99.812 | No | 235.017 |
| 3 | 562 | WB Washtenaw + Glencoe Hills | 143 | 5.206 | 99.718 | No | 234.267 |
| 4 | 560 | WB Washtenaw + 4825 Washtenaw | 111 | 6.507 | 99.624 | No | 234.250 |
| 5 | 561 | WB Washtenaw + Glencoe Crossing | 111 | 6.501 | 99.531 | No | 234.033 |
| 6 | 563 | WB Washtenaw + Crystal | 143 | 5.200 | 99.437 | No | 234.017 |
| 7 | 344 | Huron + State | 228 | 3.439 | 99.249 | No | 233.867 |
| 8 | 612 | SB Carpenter + Miles of Golf | 54 | 16.700 | 99.155 | No | 233.800 |
| 9 | 613 | SB Carpenter + Green Meadows | 54 | 16.698 | 99.061 | No | 233.767 |
| 10 | 615 | SB Carpenter + Center Valley | 54 | 16.688 | 98.873 | No | 233.633 |

### C. Trips among longer-wait stops

First targets places with longer waits where seating could help, then ranks them by scheduled service so the highest priority goes to stops with more opportunities for people to use it.

Require headway strictly above the median (30.000000 min), then rank weekday trips within that cohort. Stops at or below the cutoff get null.

#### Top ten across all stops

| Rank | Stop ID | Stop name | Weekday trips | Peak gap (min) | Score | Bench/shelter | Candidate raw value |
| ---: | --- | --- | ---: | ---: | ---: | --- | ---: |
| 1 | 879 | Maple + Jackson | 31 | 31.008 | 65.217 | No | 31.000 |
| 2 | 364 | Maple + Maple Village | 31 | 31.000 | 65.217 | No | 31.000 |
| 3 | 778 | Platt + Lookout | 31 | 30.947 | 65.217 | No | 31.000 |
| 4 | 1516 | Stadium + Arbordale | 31 | 30.944 | 65.217 | No | 31.000 |
| 5 | 776 | Huron Pkwy + Platt | 31 | 30.939 | 65.217 | No | 31.000 |
| 6 | 753 | Stadium + Federal | 31 | 30.936 | 65.217 | No | 31.000 |
| 7 | 423 | S - Huron River at Schooner Cove | 31 | 30.650 | 65.217 | No | 31.000 |
| 8 | 434 | S - Huron River east of High Ridge | 31 | 30.550 | 65.217 | No | 31.000 |
| 9 | 433 | S - Huron River east of Lakecrest | 31 | 30.433 | 65.217 | No | 31.000 |
| 10 | 771 | Huron Pkwy + Boulder | 31 | 30.250 | 65.217 | No | 31.000 |

#### Top ten with the default amenity filter

| Rank | Stop ID | Stop name | Weekday trips | Peak gap (min) | Score | Bench/shelter | Candidate raw value |
| ---: | --- | --- | ---: | ---: | ---: | --- | ---: |
| 1 | 879 | Maple + Jackson | 31 | 31.008 | 65.217 | No | 31.000 |
| 2 | 364 | Maple + Maple Village | 31 | 31.000 | 65.217 | No | 31.000 |
| 3 | 778 | Platt + Lookout | 31 | 30.947 | 65.217 | No | 31.000 |
| 4 | 1516 | Stadium + Arbordale | 31 | 30.944 | 65.217 | No | 31.000 |
| 5 | 776 | Huron Pkwy + Platt | 31 | 30.939 | 65.217 | No | 31.000 |
| 6 | 753 | Stadium + Federal | 31 | 30.936 | 65.217 | No | 31.000 |
| 7 | 423 | S - Huron River at Schooner Cove | 31 | 30.650 | 65.217 | No | 31.000 |
| 8 | 434 | S - Huron River east of High Ridge | 31 | 30.550 | 65.217 | No | 31.000 |
| 9 | 433 | S - Huron River east of Lakecrest | 31 | 30.433 | 65.217 | No | 31.000 |
| 10 | 771 | Huron Pkwy + Boulder | 31 | 30.250 | 65.217 | No | 31.000 |

## Recommendation

Choose A if the club wants one continuous priority score that combines the two available service signals. It retains the complete-case coverage of the current formula, produces a broadly spread score, and avoids the hard cutoff of C. Product ties remain possible and a wide percentile distribution is expected from ranking the product. That wider scale does not prove stronger real-world differentiation. B measures the span covered by the schedule, which can give similar results to two very different service patterns. C is useful if the club explicitly wants to consider only longer-wait stops, but makes the comparison unavailable for the other otherwise scored stops.

Scheduled trips are a proxy for ridership, not boardings. The product is a prioritization heuristic, not the number of people waiting or their observed waiting minutes. It combines all-day scheduled departures with peak gaps, omits riders and direction-specific demand, and remains null where either peak lacks two usable departures. If adopted, the popup should explain the multiplication and the percentile of the combined result while keeping the two input bars as context.
