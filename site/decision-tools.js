"use strict";

// Derive exactly 100 displayed points using largest remainders.
function weightShares(weights) {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(weights).map(([key, value]) => [key, total ? value / total : 0]));
}

function displayShares(shares) {
  const exact = Object.entries(shares).map(([key, fraction]) => [key, fraction * 100]);
  const rounded = Object.fromEntries(exact.map(([key, value]) => [key, Math.floor(value)]));
  const remaining = exact.some(([, value]) => value > 0) ? 100 - Object.values(rounded).reduce((a, b) => a + b, 0) : 0;
  exact.sort((a, b) => (b[1] - Math.floor(b[1])) - (a[1] - Math.floor(a[1])));
  for (const [key] of exact.slice(0, remaining)) rounded[key]++;
  return rounded;
}

// Keep missing positively weighted scores out of the blend.
function activeScore(stop, state, shares = weightShares(state.weights)) {
  if (state.mode === "single") return stop[state.selectedScore] ?? null;
  const used = Object.entries(shares).filter(([, share]) => share > 0);
  if (!used.length || used.some(([key]) => stop[key] == null)) return null;
  return used.reduce((score, [key, share]) => score + stop[key] * share, 0);
}

// Apply the same eligibility rule to rankings and planner additions.
function matchesFilters(stop, state, scoreKeys) {
  const { hideBenched, routes, completeDataOnly } = state.filters;
  return !(hideBenched && stop.has_bench) &&
    (!routes.length || stop.routes.some(route => routes.includes(route))) &&
    (!completeDataOnly || scoreKeys.every(key => stop[key] != null));
}

// Derive the full view once for each rendered state.
function deriveView(stops, state, keys) {
  const shares = weightShares(state.weights);
  const scoring = stop => activeScore(stop, state, shares);
  const candidates = stops.filter(stop => matchesFilters(stop, state, keys));
  const eligible = new Set(candidates.map(stop => stop.stop_id));
  const scored = candidates.map(stop => ({ stop, value: scoring(stop) }));
  const ranked = scored.filter(item => item.value != null).sort((a, b) =>
    b.value - a.value || (b.stop.impact_score ?? -1) - (a.stop.impact_score ?? -1) ||
    a.stop.stop_id.localeCompare(b.stop.stop_id, "en", { numeric: true }));
  return { scoring, eligible, ranked, shares,
    excluded: Object.values(shares).some(Boolean) ? scored.length - ranked.length : 0 };
}

// Fill a config-owned sentence template with display values.
function message(template, fields = {}) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(fields[key] ?? ""));
}

// Use one accessible native button for each action.
function decisionButton(text, action) {
  const button = element("button", "decision-button", text);
  button.type = "button";
  button.addEventListener("click", action);
  return button;
}

// Build the score panel extensions once, preserving focused sliders.
function buildBlend(ui, config, state, update) {
  const { tier2 } = config;
  const modes = element("div", "mode-options");
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", tier2.text.modeLabel);
  const buttons = Object.fromEntries(Object.entries(tier2.mode).map(([key, label]) =>
    [key, decisionButton(label, () => update(s => { s.mode = key; }))]));
  modes.append(...Object.values(buttons));
  const panel = element("div", "blend-controls");
  const inputs = Object.entries(config.scores).map(([key, score]) => {
    const label = element("label", "weight-label");
    const name = element("span", "", score.label);
    const input = element("input");
    const share = element("output");
    Object.assign(input, { type: "range", min: 0, max: tier2.weightMax, value: state.weights[key] });
    input.setAttribute("aria-label", score.label);
    input.addEventListener("input", () => update(s => { s.weights[key] = Number(input.value); }));
    label.append(name, share, input);
    panel.append(label);
    return { key, input, share };
  });
  const readout = element("p", "decision-note");
  const excluded = element("p", "decision-note");
  panel.append(decisionButton(tier2.text.reset, () => update(s => {
    for (const key of Object.keys(s.weights)) s.weights[key] = tier2.equalWeight;
  })), readout, excluded);
  ui.prepend(modes);
  ui.append(panel);
  return { buttons, panel, inputs, readout, excluded };
}

// Describe where the current blend puts emphasis.
function updateBlend(controls, config, state, view) {
  const shares = displayShares(view.shares);
  for (const [mode, button] of Object.entries(controls.buttons)) {
    button.setAttribute("aria-pressed", String(state.mode === mode));
  }
  controls.panel.hidden = state.mode !== "blend";
  for (const { key, input, share } of controls.inputs) {
    input.value = state.weights[key];
    share.textContent = `${shares[key]}%`;
    input.setAttribute("aria-valuetext", message(config.tier2.text.share, { value: shares[key] }));
  }
  const values = Object.values(view.shares);
  const max = Math.max(...values);
  const top = Object.keys(view.shares).filter(key => view.shares[key] === max);
  const copy = config.blendReadouts;
  controls.readout.textContent = !max ? copy.zero :
    max - Math.min(...values) <= config.tier2.nearEqual ? copy.equal :
    top.length > 1 ? message(copy.tie, { labels: top.map(key => config.scores[key].label).join(config.tier2.text.driverJoin) }) : copy[top[0]];
  controls.excluded.textContent = message(config.tier2.text.excluded, { count: view.excluded });
}

// Build an accessible multi-select using independent route checkboxes.
function buildFilters(ui, stops, config, update) {
  const { text } = config.tier2;
  function checkbox(label, action) {
    const wrapper = element("label", "filter-option");
    const input = element("input");
    input.type = "checkbox";
    input.addEventListener("change", () => action(input.checked));
    wrapper.append(input, document.createTextNode(label));
    return { wrapper, input };
  }
  const bench = checkbox(text.hide, checked => update(s => { s.filters.hideBenched = checked; }));
  const complete = checkbox(text.complete, checked => update(s => { s.filters.completeDataOnly = checked; }));
  const disclosure = element("details", "route-selector");
  const caption = element("summary", "", text.routes);
  const routes = [...new Set(stops.flatMap(stop => stop.routes))].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const grid = element("div", "route-grid");
  const inputs = routes.map(route => {
    const option = checkbox(route, checked => update(s => {
      s.filters.routes = checked ? [...s.filters.routes, route] : s.filters.routes.filter(value => value !== route);
    }));
    grid.append(option.wrapper);
    return { route, input: option.input };
  });
  disclosure.append(caption, element("p", "decision-note", text.routeHelp), grid);
  const count = element("p", "decision-note");
  ui.append(bench.wrapper, element("p", "decision-note", text.context), complete.wrapper, disclosure,
    decisionButton(text.clearFilters, () => update(s => {
      s.filters = defaultFilters(config);
    })), count);
  return { bench, complete, inputs, count, caption };
}

// Keep the filter controls synchronized after a clear operation.
function updateFilters(controls, filters, view, total, text) {
  controls.bench.input.checked = filters.hideBenched;
  controls.complete.input.checked = filters.completeDataOnly;
  for (const { route, input } of controls.inputs) input.checked = filters.routes.includes(route);
  controls.caption.textContent = `${text.routes} · ${filters.routes.length ?
    message(text.routesSummary, { count: filters.routes.length }) : text.routesNone}`;
  controls.count.textContent = message(text.showing, { shown: view.eligible.size, total });
}

// Build a reusable disclosure for each panel.
function decisionPanel(name, title, open = false) {
  const panel = element("details", "decision-panel");
  panel.dataset.panel = name;
  panel.open = open;
  const body = element("div", "decision-body");
  panel.append(element("summary", "", title), body);
  return { panel, body };
}

// Maintain focus when a ranked or plan item survives a re-render.
function replaceList(list, items) {
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
  list.replaceChildren(...items);
  if (focused) {
    const next = [...list.querySelectorAll("[data-focus-key]")].find(node => node.dataset.focusKey === focused);
    (next ?? list).focus({ preventScroll: true });
  }
}

// Build the rank controls and list shell.
function buildRanking(ui, config, update) {
  const { text, limits } = config.tier2;
  const label = element("label", "rank-limit", text.limit);
  const select = element("select");
  for (const limit of limits) select.append(new Option(String(limit), limit));
  select.addEventListener("change", () => update(s => { s.limit = Number(select.value); }));
  select.title = text.ties;
  label.append(select);
  const empty = element("p", "decision-note");
  const list = element("ol", "rank-list");
  list.tabIndex = -1;
  ui.append(label, element("p", "decision-note", text.ties), empty, list);
  return { select, empty, list };
}

// Render rank, active score, and all three component chips.
function updateRanking(ui, config, state, view, markerLayer, label) {
  const { text } = config.tier2;
  ui.select.value = state.limit;
  const items = view.ranked.slice(0, state.limit).map(({ stop, value }, index) => {
    const item = element("li");
    const caption = message(text.rankedLabel, { rank: index + 1, name: stop.stop_name, label, value: Math.round(value) });
    const button = decisionButton(caption, () => markerLayer.goTo(stop.stop_id, config.tier2.focusZoom));
    button.classList.add("rank-stop");
    button.dataset.focusKey = stop.stop_id;
    const chips = element("span", "score-chips");
    for (const [key, score] of Object.entries(config.scores)) {
      chips.append(element("span", "", `${score.label} ${stop[key] == null ? text.noData : Math.round(stop[key])}`));
    }
    button.append(chips);
    for (const event of ["focus", "pointerenter"]) button.addEventListener(event, () => markerLayer.highlight(stop.stop_id, true));
    for (const event of ["blur", "pointerleave"]) button.addEventListener(event, () => markerLayer.highlight(stop.stop_id, false));
    item.append(button);
    return item;
  });
  ui.empty.hidden = items.length > 0;
  const allZero = state.mode === "blend" && !Object.values(view.shares).some(Boolean);
  ui.empty.textContent = allZero ? text.emptyWeights : text.empty;
  replaceList(ui.list, items);
}

// Create cost and clear controls without recreating the numeric input.
function buildPlanner(ui, config, update) {
  const { text } = config.tier2;
  const list = element("ul", "plan-list");
  list.tabIndex = -1;
  const count = element("p", "plan-count");
  const empty = element("p", "decision-note", text.planEmpty);
  const label = element("label", "cost-label", text.cost);
  const cost = element("input");
  Object.assign(cost, { type: "number", inputMode: "decimal", min: "0", step: "any" });
  const help = element("p", "decision-note", text.costHelp);
  const error = element("p", "cost-error");
  help.id = "cost-help";
  error.id = "cost-error";
  cost.setAttribute("aria-describedby", "cost-help cost-error");
  cost.addEventListener("input", () => update(s => {
    const value = cost.valueAsNumber;
    s.costInvalid = cost.validity.badInput || (cost.value !== "" && !(Number.isFinite(value) && value > 0 && Number.isFinite(value * config.tier2.planCap)));
    s.benchCost = !s.costInvalid && value > 0 ? value : null;
  }));
  label.append(cost);
  const total = element("p", "plan-total");
  const summary = element("ul", "plan-averages");
  const clear = decisionButton(text.clear, () => update(s => {
    if (s.confirmClear) s.plan = [];
    s.confirmClear = s.plan.length > 0 && !s.confirmClear;
  }));
  const cancel = decisionButton(text.cancel, () => update(s => { s.confirmClear = false; }));
  ui.append(count, empty, list, label, help, error, total, summary, clear, cancel, element("p", "decision-note", text.resets));
  return { list, count, empty, cost, error, total, summary, clear, cancel };
}

// Compare means using the number of available scores in each group.
function formatMean(stops, field, text) {
  const values = stops.map(stop => stop[field]).filter(value => value != null);
  const avg = values.length ? (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1) : text.noData;
  return message(text.mean, { value: avg, count: values.length });
}

// Render plan membership, validation, cost, and component comparisons.
function updatePlanner(ui, config, state, view, byStop, averages, update) {
  const { text, planCap } = config.tier2;
  const planned = state.plan.map(id => byStop.get(id));
  ui.count.textContent = message(text.count, { count: planned.length, cap: planCap });
  ui.empty.hidden = planned.length > 0;
  ui.cost.setAttribute("aria-invalid", String(state.costInvalid));
  ui.error.textContent = state.costInvalid ? text.costInvalid : "";
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  ui.total.textContent = state.benchCost == null ? text.costEmpty :
    message(text.total, { total: money.format(state.benchCost * planned.length) });
  ui.summary.replaceChildren(...Object.entries(config.scores).map(([key, score]) =>
    element("li", "", message(text.metric, { label: score.label, plan: formatMean(planned, key, text), all: averages[key] }))));
  const items = planned.map(stop => {
    const item = element("li");
    const name = element("span", "", stop.stop_name);
    if (!view.eligible.has(stop.stop_id)) name.append(element("small", "", text.filtered));
    const remove = decisionButton(text.remove, () => update(s => {
      s.plan = s.plan.filter(id => id !== stop.stop_id);
      s.confirmClear = false;
    }));
    remove.dataset.focusKey = stop.stop_id;
    item.append(name, remove);
    return item;
  });
  replaceList(ui.list, items);
  ui.clear.textContent = state.confirmClear ? text.confirm : text.clear;
  ui.clear.disabled = !planned.length;
  ui.cancel.hidden = !state.confirmClear;
}

// Build each input row with a bar only when a percentile exists.
function driverRow(driver, config) {
  const { text } = config.tier2;
  const meta = config.variables[driver.field];
  const row = element("div", "driver-row");
  row.append(element("div", "", `${meta.label} · ${formatValue(driver.raw, meta.unit, text.noData)}`));
  if (driver.percentile == null) {
    row.append(element("small", "", text.noData));
    return row;
  }
  const track = element("div", "score-track");
  track.setAttribute("aria-hidden", "true");
  const fill = element("span");
  fill.style.width = `${driver.percentile}%`;
  track.append(fill);
  row.append(track, element("small", "", message(text.percentile, { value: Math.round(driver.percentile) })));
  return row;
}

// Explain component and weighted blend inputs using configured phrases.
function buildDrivers(stop, config, state, view) {
  const { text } = config.tier2;
  const keys = state.mode === "blend" ? Object.keys(config.scores) : [state.selectedScore];
  const groups = keys.map(key => {
    const score = config.scores[key];
    const weight = state.mode === "blend" ? view.shares[key] : 1;
    const values = score.variables.map(field => ({ field, raw: stop[field],
      percentile: stop[`pctl_${field}`], weight }));
    values.sort((a, b) => (b.percentile ?? -1) - (a.percentile ?? -1));
    return { score, weight, values };
  });
  const drivers = groups.flatMap(group => group.values).filter(item => item.percentile != null && item.weight > 0)
    .sort((a, b) => b.percentile * b.weight - a.percentile * a.weight).slice(0, 2);
  const phrases = drivers.map(item => config.driverPhrases[item.field][item.percentile >= config.tier2.driverHighThreshold ? "high" : "low"]);
  const section = element("section", "drivers");
  section.append(element("h4", "", text.why),
    element("p", "", phrases.length ? message(text.drivers, { phrases: phrases.join(text.driverJoin) }) : text.noDrivers),
    element("p", "variable-definition", text.percentileHelp));
  for (const { score, weight, values } of groups) {
    if (state.mode === "blend") section.append(element("h5", "", weight ? score.label : `${score.label} · ${text.unweighted}`));
    for (const item of values) section.append(driverRow(item, config));
  }
  return section;
}

// Keep planner eligibility in sync with filters, existing benches, and capacity.
function popupPlanAction(stop, config, state, view, update) {
  const { text, planCap } = config.tier2;
  const planned = state.plan.includes(stop.stop_id);
  const container = element("div", "popup-plan");
  let blocked = "";
  if (stop.has_bench) blocked = text.benchBlocked;
  else if (!planned && !view.eligible.has(stop.stop_id)) blocked = text.filterBlocked;
  else if (!planned && state.plan.length >= planCap) blocked = message(text.cap, { cap: planCap });
  const action = decisionButton(planned ? text.remove : text.add, () => update(s => {
    if (planned) s.plan = s.plan.filter(id => id !== stop.stop_id);
    else if (!s.plan.includes(stop.stop_id) && s.plan.length < planCap) s.plan.push(stop.stop_id);
    s.confirmClear = false;
  }));
  action.disabled = Boolean(blocked);
  container.append(action);
  if (blocked) container.append(element("p", "decision-note", blocked));
  return container;
}

// Read filter defaults without mutating the published configuration.
function defaultFilters(config) {
  const defaults = config.tier2.defaultFilters;
  return { ...defaults, routes: [...defaults.routes] };
}

// Hold interactive state here and coalesce slider events into one frame.
function makeDecisionState(config) {
  return {
    selectedScore: config.default_score, mode: "single",
    weights: Object.fromEntries(Object.keys(config.scores).map(key => [key, config.tier2.equalWeight])),
    filters: defaultFilters(config), limit: config.tier2.limits[0],
    plan: [], benchCost: null, costInvalid: false, confirmClear: false,
    mobilePanel: "scores",
  };
}

// Mount all decision panels and pass the same derived view to each renderer.
function startDecisionTools(config, stops, markerLayer) {
  const features = stops.features.map(feature => feature.properties);
  const keys = Object.keys(config.scores);
  const byStop = new Map(features.map(stop => [stop.stop_id, stop]));
  const state = makeDecisionState(config);
  const { title, text } = config.tier2;
  const panelIds = ["scores", "filters", "ranked", "plan"];
  const panels = panelIds.map(id => decisionPanel(id, title[id], id === "scores" || id === "ranked"));
  const [scores, filters, ranking, plan] = panels.map(item => item.body);
  const controls = byId("scores");
  scores.append(controls);
  byId("decision-panels").append(...panels.map(item => item.panel));
  let pending = false;
  const update = change => {
    change(state);
    if (!pending) {
      pending = true;
      requestAnimationFrame(() => { pending = false; render(); });
    }
  };
  const blend = buildBlend(controls, config, state, update);
  const filterControls = buildFilters(filters, features, config, update);
  const rankingControls = buildRanking(ranking, config, update);
  const planControls = buildPlanner(plan, config, update);
  const averages = Object.fromEntries(keys.map(key => [key, formatMean(features, key, text)]));
  const phone = matchMedia("(max-width: 48rem)");
  wirePanels(panels, phone, state, update);
  buildControls(config, key => update(s => { s.selectedScore = key; }));
  const render = () => renderDecisionView({ config, state, features, keys, markerLayer, blend, filterControls,
    rankingControls, planControls, averages, byStop, update, panels, phone });
  render();
}

// Respect native disclosure behavior and keep a single phone sheet open.
function wirePanels(panels, phone, state, update) {
  for (const { panel } of panels) {
    panel.querySelector("summary").addEventListener("click", event => {
      if (!phone.matches) return;
      event.preventDefault();
      update(s => { s.mobilePanel = s.mobilePanel === panel.dataset.panel ? null : panel.dataset.panel; });
    });
  }
  phone.addEventListener("change", () => update(() => {}));
}

// Render controls, overlays, ranking, plan, and announcement together.
function renderDecisionView(context) {
  const { config, state, features, keys, markerLayer, blend, filterControls, rankingControls,
    planControls, averages, byStop, update, panels, phone } = context;
  const { text } = config.tier2;
  const view = deriveView(features, state, keys);
  const isBlend = state.mode === "blend";
  const selected = config.scores[state.selectedScore];
  const label = isBlend ? text.blend : selected.label;
  byId("score-options").hidden = isBlend;
  byId("score-description").textContent = isBlend ? text.blendDescription : selected.description;
  markerLayer.renderStops(view.scoring, { state, view, update });
  updateBlend(blend, config, state, view);
  updateFilters(filterControls, state.filters, view, features.length, text);
  updateRanking(rankingControls, config, state, view, markerLayer, label);
  updatePlanner(planControls, config, state, view, byStop, averages, update);
  renderLegend(label, config);
  if (phone.matches) for (const { panel } of panels) panel.open = panel.dataset.panel === state.mobilePanel;
  const announcement = message(text.announce, {
    count: Math.min(state.limit, view.ranked.length), label,
    shown: view.eligible.size, total: features.length, planned: state.plan.length,
  });
  if (byId("decision-live").textContent !== announcement) byId("decision-live").textContent = announcement;
}


