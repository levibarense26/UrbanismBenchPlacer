"use strict";

const COLORS = ["#f3ec9b", "#b7d47e", "#6eac83", "#337b79", "#254c68", "#20273f"];
const SIZE_RANGE = [5, 11];
const BENCH_STYLE = { radius: 9, color: "#111", weight: 4, fillColor: "#fff", fillOpacity: 1 };
const MISSING_STYLE = { radius: 4, color: "#68716d", weight: 1.5, fill: false };
const ROUTE_STYLE = { color: "#6f7773", weight: 2, opacity: 0.6 };
const POPUP_OPTIONS = { maxWidth: 290, minWidth: 180, autoPanPaddingTopLeft: [14, 100] };
const byId = id => document.getElementById(id);

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

async function loadJson(name) {
  try {
    const response = await fetch(`data/${name}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    throw new Error(`Could not load data/${name} (${error.message}).`);
  }
}

async function loadMapData() {
  const config = await pageConfig;
  const names = ["stops.geojson", "routes.geojson", config.unlinked_benches_file];
  const results = await Promise.allSettled(names.map(name => loadJson(name)));
  const messages = results.filter(item => item.status === "rejected").map(item => item.reason.message);
  if (messages.length) throw new Error(messages.join(" "));
  const [stops, routes, benches] = results.map(item => item.value);
  return { config, stops, routes, benches };
}

function getColor(score) {
  const index = score / 100 * (COLORS.length - 1);
  const lower = Math.floor(index);
  const upper = Math.min(lower + 1, COLORS.length - 1);
  const rgb = [1, 3, 5].map(offset => {
    const start = parseInt(COLORS[lower].slice(offset, offset + 2), 16);
    const end = parseInt(COLORS[upper].slice(offset, offset + 2), 16);
    return Math.round(start + (end - start) * (index - lower));
  });
  return `rgb(${rgb.join(",")})`;
}

function getRadius(score) {
  const [min, max] = SIZE_RANGE;
  return min + (max - min) * score / 100;
}

function stopStyle(stop, score) {
  if (stop.has_bench) return { ...BENCH_STYLE, fill: true };
  if (score == null) return { ...MISSING_STYLE };
  return { radius: getRadius(score), color: "#33473d", weight: 0.8, fill: true,
    fillColor: getColor(score), fillOpacity: 0.92 };
}

function formatValue(value, unit, missing = "No data") {
  if (value == null) return missing;
  if (unit === "%") return `${value.toFixed(1)}%`;
  if (unit === "min") return `${value.toFixed(1)} min`;
  return `${value.toLocaleString()} ${unit}`;
}

function scoreRows(stop, config, selected) {
  const rows = element("div", "popup-scores");
  for (const [key, score] of Object.entries(config.scores)) {
    const value = stop[key];
    const row = element("div", `popup-score${key === selected ? " selected" : ""}`);
    const name = element("span", "", score.label);
    if (key === selected) name.setAttribute("aria-label", `${score.label}, selected`);
    const track = element("span", "score-track");
    track.setAttribute("aria-hidden", "true");
    const fill = element("span");
    fill.style.width = `${value ?? 0}%`;
    track.append(fill);
    row.append(name, track, element("span", "score-value", value == null ? "No data" : Math.round(value)));
    rows.append(row);
  }
  return rows;
}

function underlyingData(stop, config) {
  const details = element("section");
  details.append(element("h4", "", "Underlying data"));
  for (const score of Object.values(config.scores)) {
    details.append(element("h5", "", score.label));
    for (const key of score.variables) {
      const { label, unit, definition } = config.variables[key];
      const line = element("p", "", `${label}: ${formatValue(stop[key], unit)}`);
      line.append(element("small", "variable-definition", definition));
      details.append(line);
    }
  }
  return details;
}

function makePopup(stop, config, context) {
  const { state, view, update } = context;
  const popup = element("article", "stop-popup");
  popup.tabIndex = 0;
  popup.append(element("h3", "", stop.stop_name ?? stop.bench_name));
  if (stop.stop_id != null) popup.append(element("p", "", `Stop ID ${stop.stop_id}`));
  if (stop.has_bench) {
    const shelterOnly = !stop.bench_source && stop.osm_shelter_source;
    popup.append(element("span", "bench-badge", shelterOnly ? config.tier2.text.shelterBadge : "Existing bench"));
  }
  if (stop.osm_shelter_source) {
    popup.append(element("p", "decision-note", config.tier2.benchSources[stop.osm_shelter_source]));
  }
  if (stop.bench_source) {
    popup.append(element("p", "decision-note", config.tier2.benchSources[stop.bench_source]));
  }
  if (stop.stop_id == null) {
    popup.append(element("p", "", stop.status_note));
    return popup;
  }
  if (state.mode === "blend") {
    const score = view.scoring(stop);
    const label = config.tier2.text.blend;
    popup.append(element("p", "bench-badge", `${label} · ${score == null ? config.tier2.text.noData : Math.round(score)}`));
  }
  popup.append(scoreRows(stop, config, state.mode === "single" ? state.selectedScore : null),
    popupPlanAction(stop, config, state, update), buildDrivers(stop, config, state, view),
    underlyingData(stop, config));
  return popup;
}

function renderLegend(label, config) {
  const { clubLegend, osmLegend } = config.tier2.text;
  const legend = byId("map-legend");
  const gradient = element("div", "gradient");
  gradient.style.background = `linear-gradient(90deg, ${COLORS.join(", ")})`;
  const labels = element("div", "gradient-labels");
  labels.append(element("span", "", "Lower priority"), element("span", "", "Higher priority"));
  const key = element("div", "legend-key");
  for (const [style, text] of [["bench", clubLegend], ["osm-diamond", osmLegend], ["missing", "No data"], ["route", "TheRide route"]]) {
    const swatch = element("span", `swatch ${style}`);
    swatch.setAttribute("aria-hidden", "true");
    key.append(swatch, element("span", "", text));
  }
  legend.replaceChildren(element("h2", "", `${label} priority`), gradient, labels, key);
}

function buildControls(config, onSelect) {
  const options = byId("score-options");
  for (const [key, score] of Object.entries(config.scores)) {
    const label = element("label");
    const input = element("input");
    Object.assign(input, { type: "radio", name: "score", value: key, checked: key === config.default_score });
    input.setAttribute("aria-describedby", "score-description");
    input.addEventListener("change", () => { if (input.checked) onSelect(key); });
    label.append(input, document.createTextNode(score.label));
    options.append(label);
  }
}

// Show readable schedule dates and the ACS period from the data config.
function renderSources(config) {
  const { data_vintage: vintage, footer } = config;
  const formatter = new Intl.DateTimeFormat(footer.locale, {
    month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });
  const date = value => formatter.format(new Date(value.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3")));
  const schedule = message(footer.schedule, { start: date(vintage.gtfs_start), end: date(vintage.gtfs_end) });
  const service = message(footer.service, { date: date(vintage.service_date) });
  const acs = message(footer.acs, { start: vintage.acs_year - 4, end: vintage.acs_year });
  byId("sources").append(element("p", "", [schedule, service, acs].join(footer.separator)),
    ...config.sources.map(text => element("p", "", text)));
}

// Reserve white diamonds for OpenStreetMap evidence.
function makeStopMarker(latLng, stop) {
  if (stop.has_bench && stop.bench_source !== "club" && stop.stop_id != null) {
    const icon = L.divIcon({ className: "osm-map-marker", iconSize: [18, 18] });
    return L.marker(latLng, { pane: "osm-amenities", icon, keyboard: false });
  }
  return L.circleMarker(latLng, { pane: stop.has_bench ? "benches" : "stops" });
}

function wireMarker(marker, stop) {
  marker.on("add", () => {
    const path = marker.getElement();
    path.setAttribute("tabindex", "0");
    path.setAttribute("role", "button");
    path.setAttribute("aria-label", `${stop.stop_name ?? stop.bench_name}${stop.has_bench ? (stop.osm_shelter_source && !stop.bench_source ? ", mapped shelter" : ", existing bench") : ""}`);
    path.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      marker.openPopup();
      marker.getPopup().getElement()?.querySelector(".stop-popup")?.focus();
    });
  });
}

// Mount, style and focus the existing Leaflet markers from decision state.
function createStopLayer(map, stops, benches, config) {
  const markers = new Map();
  let popupContext;
  for (const feature of [...stops.features, ...benches.features]) {
    const [lng, lat] = feature.geometry.coordinates;
    const props = feature.properties;
    const marker = makeStopMarker([lat, lng], props);
    marker.bindPopup(() => makePopup(props, config, popupContext), POPUP_OPTIONS);
    wireMarker(marker, props);
    markers.set(props.stop_id ?? props.bench_id, { marker, props });
  }
  function renderStops(scoring, context) {
    popupContext = context;
    const planned = new Set(context.state.plan);
    for (const [id, { marker, props }] of markers) {
      const inPlan = planned.has(id);
      if (!(props.has_bench || context.view.eligible.has(id) || inPlan)) {
        if (map.hasLayer(marker)) marker.remove();
        continue;
      }
      if (marker instanceof L.CircleMarker) {
        const { radius, ...style } = stopStyle(props, scoring(props));
        style.dashArray = inPlan ? "5 3" : null;
        if (inPlan) { style.weight = 3; style.color = "#40205a"; }
        marker.setStyle(style).setRadius(radius);
      }
      if (!map.hasLayer(marker)) marker.addTo(map);
      if (marker.isPopupOpen()) refreshPopup(marker);
    }
  }
  function goTo(id, zoom) {
    const { marker } = markers.get(id);
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), zoom));
    marker.openPopup();
    marker.getPopup().getElement()?.querySelector(".stop-popup")?.focus({ preventScroll: true });
  }
  function highlight(id, active) {
    markers.get(id)?.marker.getElement()?.classList.toggle("map-marker-highlight", active);
  }
  return { renderStops, goTo, highlight };
}

// Preserve focus and scroll while refreshing an open popup.
function refreshPopup(marker) {
  const popup = marker.getPopup();
  const wrapper = popup.getElement();
  const scroll = wrapper.querySelector(".stop-popup")?.scrollTop ?? 0;
  const focused = wrapper.contains(document.activeElement);
  const inPlanner = document.activeElement?.closest(".popup-plan");
  popup.update();
  const body = wrapper.querySelector(".stop-popup");
  body.scrollTop = scroll;
  if (focused) {
    const action = inPlanner ? body.querySelector(".popup-plan button:enabled") : null;
    (action ?? body).focus({ preventScroll: true });
  }
}

async function loadBasemap() {
  try {
    const { basemapKey } = await loadJson("carto.local.json");
    if (typeof basemapKey !== "string" || !basemapKey.trim()) {
      throw new Error("Missing basemap key in data/carto.local.json.");
    }
    return { url: `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(basemapKey)}` };
  } catch (error) {
    return { message: `${error.message} Run pipeline/configure_carto.py to enable the basemap.` };
  }
}

function makeMap(config, routes, basemap) {
  const map = L.map("map", { zoomControl: false }).setView(config.center, config.zoom);
  if (config.bounds) map.fitBounds(config.bounds, { padding: [34, 34], maxZoom: 13 });
  L.control.zoom({ position: "topright" }).addTo(map);
  if (basemap.url) L.tileLayer(basemap.url, {
    maxZoom: 20, subdomains: "abcd",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
  }).addTo(map);
  map.createPane("routes").style.zIndex = 390;
  map.createPane("stops").style.zIndex = 410;
  map.createPane("osm-amenities").style.zIndex = 419;
  map.createPane("benches").style.zIndex = 420;
  L.geoJSON(routes, { pane: "routes", style: ROUTE_STYLE, interactive: false }).addTo(map);
  return map;
}

async function start() {
  const status = byId("status");
  try {
    const [{ config, stops, routes, benches }, basemap] = await Promise.all([loadMapData(), loadBasemap()]);
    if (!window.L) throw new Error("Could not load Leaflet (leaflet.js).");
    document.querySelector(".decision-layout").hidden = false;
    const map = makeMap(config, routes, basemap);
    const markerLayer = createStopLayer(map, stops, benches, config);
    startDecisionTools(config, stops, markerLayer);
    renderSources(config);
    status.hidden = !basemap.message;
    if (basemap.message) status.textContent = basemap.message;
  } catch (error) {
    status.textContent = error.message;
    status.dataset.error = "true";
  }
}

start();

