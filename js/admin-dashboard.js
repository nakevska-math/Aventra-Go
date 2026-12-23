/* =========================================
   Aventra Go — Admin dashboard (Overview tab)
   A report of the agency's bookings for a chosen period, always compared
   with the same dates one year earlier. It only reads data.

   On the page (top to bottom):
   - greeting, today's date and a one-sentence summary;
   - filters: period buttons (Full year, Half year, Quarter, 30 days) and
     status chips (All / Pending / Confirmed / Cancelled);
   - 4 number cards (KPIs) with the change against the year before and a
     small sparkline; a card is a button that picks the big chart's figure;
   - a line chart (SVG): the chosen figure, 7 days at a time, this year
     (full line) and the year before (dashed line), with a tooltip;
   - a donut (SVG) for bookings per status, bars for the most booked tours,
     columns for travelers per destination;
   - a table of the period's bookings: search, status filter, sort, pages.

   Rules used for the numbers (spec/admin-dashboard.md):
   - A booking belongs to the day it was made (bookings.created_at).
   - Revenue: sum of total_price of Confirmed bookings (null counts as 0).
   - Active bookings: Pending + Confirmed. Cancelled is never active.
   - Travelers: sum of travelers of active bookings.

   Security lives in the database, not here:
   - RLS "Admins can read all bookings" / "Admins can read all profiles":
     only an admin gets every booking and every customer name. A customer
     who opens this page gets only their own rows, so nothing leaks.
   - RLS "Anyone can read tours" / "Anyone can read destinations".
   The role check below only shows a friendly "no access" message.

   Motion (design only): cards fade in one after another (CSS), numbers count
   to their new value, the donut draws itself, bars and columns grow on the
   first load. With prefers-reduced-motion everything shows at once.
   Screen readers always get the real number from a visually hidden span
   (.sr-only); only the visible copy (aria-hidden) is animated.
   ========================================= */

import { supabase } from "./supabaseClient.js";

const $ = (sel, ctx = document) => ctx.querySelector(sel);

const statusEl = $("#dashboard-status");
const messageEl = $("#dashboard-message");
const dashboardEl = $("#dashboard");
const tabsEl = $("#admin-tabs");
const liveEl = $("#dashboard-live");

const STATUSES = ["Pending", "Confirmed", "Cancelled"];
const ACTIVE = ["Pending", "Confirmed"];
const LOAD_ERROR = "Could not load";
const SVG_NS = "http://www.w3.org/2000/svg";

// Only the columns the dashboard needs (option B in the new-dashboard-card skill)
const BOOKING_COLUMNS =
  "id, tour_id, travelers, total_price, status, created_at, " +
  "customer:profiles(full_name), " +
  "tour:tours(title, destination_id, destination:destinations(name, country))";

/* =========================================
   Formatting helpers
   ========================================= */
const priceFormat = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const axisMoneyFormat = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1,
});
const todayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const countFormat = (n) => Math.round(n).toLocaleString("en-IE");
const moneyFormat = (n) => priceFormat.format(n);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function plural(count, word) {
  return `${countFormat(count)} ${word}${Math.round(count) === 1 ? "" : "s"}`;
}

function fmtPct(x) {
  const v = Math.abs(x) * 100;
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)}%`;
}

const signedPct = (cur, prev) => (prev > 0 ? `${cur >= prev ? "+" : "−"}${fmtPct((cur - prev) / prev)}` : "—");

function destinationLabel(dest) {
  if (!dest) return "Other";
  return dest.country ? `${dest.name}, ${dest.country}` : dest.name;
}

// Small helper: create an element with a class and text
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text; // textContent: text from the database is never run as HTML
  return node;
}

// The same for SVG elements (they need their own namespace)
function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

const money = (value) => Number(value ?? 0); // total_price can be null -> 0
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* =========================================
   Dates. Every day is a local calendar day, written as "YYYY-MM-DD",
   so days can be compared as text ("2026-01-05" < "2026-02-01").
   ========================================= */
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 86_400_000);

/** The same day `months` months earlier (31 Mar - 1 month = 28/29 Feb). */
function monthsBefore(date, months) {
  const first = new Date(date.getFullYear(), date.getMonth() - months, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), lastDay));
}
const yearBefore = (d) => monthsBefore(d, 12);

function fmtDay(d, { year = false, weekday = false } = {}) {
  return `${weekday ? `${WEEKDAYS[d.getDay()]} ` : ""}${d.getDate()} ${MONTHS[d.getMonth()]}${year ? ` ${d.getFullYear()}` : ""}`;
}

function fmtRange(a, b) {
  const sameYear = a.getFullYear() === b.getFullYear();
  return `${fmtDay(a, { year: !sameYear })} – ${fmtDay(b, { year: true })}`;
}

const TODAY = startOfDay(new Date());

/* The period buttons. Every period ends today (today included). */
const PRESETS = [
  { id: "year", label: "Full year", hint: "Last 12 months, including today", from: addDays(monthsBefore(TODAY, 12), 1) },
  { id: "half", label: "Half year", hint: "Last 6 months, including today", from: addDays(monthsBefore(TODAY, 6), 1) },
  { id: "quarter", label: "Quarter", hint: "Last 3 months, including today", from: addDays(monthsBefore(TODAY, 3), 1) },
  { id: "30", label: "30 days", hint: "Last 30 days, including today", from: addDays(TODAY, -29) },
];

/* =========================================
   The figures (KPIs)
   value(b): how much one booking adds to the figure.
   ========================================= */
const METRICS = {
  revenue: {
    label: "Revenue",
    chart: "Revenue, week by week",
    invert: false,
    value: (b) => (b.status === "Confirmed" ? money(b.total_price) : 0),
    format: moneyFormat,
    axis: (v) => (v >= 10_000 ? axisMoneyFormat.format(v) : priceFormat.format(v)),
    empty: "No Confirmed bookings in this period.",
  },
  bookings: {
    label: "Bookings",
    chart: "Bookings, week by week",
    invert: false,
    value: () => 1,
    format: countFormat,
    short: (v) => plural(v, "booking"),
    axis: countFormat,
    empty: "No bookings were made in this period.",
  },
  travelers: {
    label: "Travelers",
    chart: "Travelers, week by week",
    invert: false,
    value: (b) => (ACTIVE.includes(b.status) ? Number(b.travelers ?? 0) : 0),
    format: countFormat,
    short: (v) => plural(v, "traveler"),
    axis: countFormat,
    empty: "No travelers in active bookings in this period.",
  },
  cancelled: {
    label: "Cancelled bookings",
    chart: "Cancelled bookings, week by week",
    invert: true, // fewer is better: a fall is green, a rise is red
    value: (b) => (b.status === "Cancelled" ? 1 : 0),
    format: countFormat,
    short: (v) => plural(v, "cancelled booking"),
    axis: countFormat,
    empty: "Not one booking was cancelled in this period.",
  },
};
const METRIC_ORDER = ["revenue", "bookings", "travelers", "cancelled"];
const shortOf = (id) => METRICS[id].short ?? METRICS[id].format;

/* =========================================
   State: what the admin has chosen
   ========================================= */
let ALL = []; // every booking, newest first (loaded once)
const state = { preset: "year", statuses: [], metric: "revenue" };
const table = { query: "", status: "all", sort: { key: "created", dir: -1 }, page: 0 };
let firstRender = true;
let view = null; // the numbers for the current filters (buildView)

/* =========================================
   Build the numbers for the chosen filters
   ========================================= */
function buildView() {
  const preset = PRESETS.find((p) => p.id === state.preset);
  const from = preset.from;
  const to = TODAY;
  const days = daysBetween(from, to) + 1;
  const pFrom = yearBefore(from);
  const pTo = yearBefore(to);
  const [fromK, toK, pFromK, pToK] = [from, to, pFrom, pTo].map(dayKey);

  // Status chips: none chosen = every status
  const chosen = state.statuses.length ? state.statuses : STATUSES;
  const inStatus = ALL.filter((b) => chosen.includes(b.status));

  const cur = inStatus.filter((b) => b.day >= fromK && b.day <= toK);
  const prev = inStatus.filter((b) => b.day >= pFromK && b.day <= pToK);
  // For the chip counts: this period, every status
  const curAll = ALL.filter((b) => b.day >= fromK && b.day <= toK);

  const sum = (list, metric) => list.reduce((s, b) => s + METRICS[metric].value(b), 0);
  const totals = {};
  for (const id of METRIC_ORDER) totals[id] = { cur: sum(cur, id), prev: sum(prev, id) };

  // Per day totals of every figure (for the charts)
  const perDay = new Map();
  for (const b of inStatus) {
    let day = perDay.get(b.day);
    if (!day) perDay.set(b.day, (day = { revenue: 0, bookings: 0, travelers: 0, cancelled: 0 }));
    for (const id of METRIC_ORDER) day[id] += METRICS[id].value(b);
  }
  // Each point = the 7 days up to that day (that day included)
  const week = (metric, end) => {
    let v = 0;
    for (let k = 0; k < 7; k++) v += perDay.get(dayKey(addDays(end, -k)))?.[metric] ?? 0;
    return v;
  };
  const rolling = {};
  for (const id of METRIC_ORDER) {
    const c = [];
    const p = [];
    for (let i = 0; i < days; i++) {
      const d = addDays(from, i);
      c.push(week(id, d));
      p.push(week(id, yearBefore(d)));
    }
    rolling[id] = { cur: c, prev: p };
  }

  // Groups: bookings per status, active bookings per tour, travelers per destination
  const statuses = STATUSES.map((s) => ({
    label: s,
    cur: cur.filter((b) => b.status === s).length,
    prev: prev.filter((b) => b.status === s).length,
  }));

  const group = (keyOf, labelOf, valueOf) => {
    const map = new Map();
    const add = (list, field) =>
      list
        .filter((b) => ACTIVE.includes(b.status))
        .forEach((b) => {
          const key = keyOf(b);
          const g = map.get(key) || { label: labelOf(b), cur: 0, prev: 0 };
          g[field] += valueOf(b);
          map.set(key, g);
        });
    add(cur, "cur");
    add(prev, "prev");
    return [...map.values()];
  };

  const tours = group(
    (b) => b.tour_id,
    (b) => b.tour?.title || "Tour",
    () => 1
  )
    .filter((t) => t.cur > 0 || t.prev > 0)
    .sort((a, b) => b.cur - a.cur || b.prev - a.prev || a.label.localeCompare(b.label))
    .slice(0, 6);

  const destinations = group(
    (b) => b.tour?.destination_id || "other",
    (b) => destinationLabel(b.tour?.destination),
    (b) => Number(b.travelers ?? 0)
  )
    .filter((d) => d.cur > 0 || d.prev > 0)
    .sort((a, b) => b.cur - a.cur || b.prev - a.prev || a.label.localeCompare(b.label))
    .slice(0, 6);

  return { preset, from, to, days, totals, rolling, statuses, tours, destinations, rows: cur, curAll };
}

/* =========================================
   Motion helpers
   ========================================= */
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/** Count the visible text of `node` from `from` to `target` in about 0.8 s (ease-out). */
function countTo(node, from, target, format) {
  if (reducedMotion.matches || from === target) {
    node.textContent = format(target);
    return;
  }
  const startTime = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - startTime) / 800);
    const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
    node.textContent = format(t < 1 ? from + (target - from) * eased : target);
    if (t < 1 && node.isConnected) requestAnimationFrame(step);
  };
  node.textContent = format(from);
  requestAnimationFrame(step);
}

/* =========================================
   Small shared pieces
   ========================================= */
const ARROW_UP = "M8 12.5v-9M4 7.5l4-4 4 4";
const ARROW_DOWN = "M8 3.5v9M4 8.5l4 4 4-4";

/** "+12.5%" with an arrow: green when good, red when bad; "—" when there is nothing to compare. */
function delta(cur, prev, invert = false) {
  const span = el("span", "delta");
  if (!(prev > 0)) {
    span.classList.add("delta--muted");
    span.append("—", el("span", "sr-only", " nothing to compare in the year before"));
    return span;
  }
  const change = (cur - prev) / prev;
  if (Math.abs(change) < 0.005) {
    span.classList.add("delta--muted");
    span.append("Level", el("span", "sr-only", " with the year before"));
    return span;
  }
  const up = change > 0;
  span.classList.add(up !== invert ? "delta--good" : "delta--bad");
  const icon = svg("svg", { viewBox: "0 0 16 16", width: 13, height: 13, "aria-hidden": "true" });
  icon.append(svg("path", { d: up ? ARROW_UP : ARROW_DOWN }));
  span.append(icon, fmtPct(change), el("span", "sr-only", up ? " up on the year before" : " down on the year before"));
  return span;
}

function statusBadge(status) {
  return el("span", `status-badge status-badge--${status.toLowerCase()}`, status);
}

function emptyText(text) {
  return el("p", "dash-empty", text);
}

function setPanel(id, ...children) {
  $(`#${id} [data-body]`).replaceChildren(...children);
}

/** Pick about `count` round steps for an axis from 0 to max (1, 2, 5, 10, 20 …). */
function niceTicks(max, count = 4) {
  const m = Math.max(1, max);
  const raw = m / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = Math.max(1, Math.round((norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag));
  const out = [];
  for (let v = 0; ; v += step) {
    out.push(v);
    if (v >= m) break;
  }
  return out;
}

/** Stretch or shrink a list of numbers to n points (for the small sparklines). */
function resample(src, n) {
  if (src.length === n) return src;
  if (src.length < 2) return new Array(n).fill(src[0] ?? 0);
  const k = (src.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => {
    const p = i * k;
    const j = Math.floor(p);
    return j + 1 < src.length ? src[j] + (src[j + 1] - src[j]) * (p - j) : src[src.length - 1];
  });
}

const r1 = (v) => Math.round(v * 10) / 10;

/** A smooth SVG line through the points that never overshoots (monotone curve). */
function linePath(xs, ys) {
  const n = xs.length;
  if (n === 0) return "";
  let p = `M${r1(xs[0])},${r1(ys[0])}`;
  if (n === 1) return p;
  if (n > 150) {
    // Many points: straight lines are smooth enough
    for (let i = 1; i < n; i++) p += `L${r1(xs[i])},${r1(ys[i])}`;
    return p;
  }
  const d = [];
  const m = [];
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const h = (xs[i + 1] - xs[i]) / 3;
    p += `C${r1(xs[i] + h)},${r1(ys[i] + m[i] * h)} ${r1(xs[i + 1] - h)},${r1(ys[i + 1] - m[i + 1] * h)} ${r1(xs[i + 1])},${r1(ys[i + 1])}`;
  }
  return p;
}

/* =========================================
   Greeting and summary sentence
   ========================================= */
function showGreeting(fullName) {
  const firstName = (fullName || "").trim().split(/\s+/)[0];
  $("#dash-greeting").textContent = firstName ? `Welcome back, ${firstName}` : "Welcome back";
  const dateEl = $("#dash-date");
  dateEl.dateTime = dayKey(TODAY);
  dateEl.textContent = todayFormat.format(TODAY);
}

/** One sentence about the period, with the key numbers in bold. */
function ledeParts(v) {
  const lead = v.preset.id === "year" ? "Across the last 12 months" : `In the ${v.days} days to ${fmtDay(v.to, { year: true })}`;
  const { bookings, revenue, travelers, cancelled } = v.totals;
  if (bookings.cur === 0) {
    return [`${lead}, no bookings were made${state.statuses.length ? " with the chosen status" : ""}.`];
  }
  const parts = [
    `${lead}, customers made `,
    { b: plural(bookings.cur, "booking") },
    " for ",
    { b: plural(travelers.cur, "active traveler") },
    ". Confirmed bookings brought ",
    { b: moneyFormat(revenue.cur) },
    cancelled.cur === 0 ? ", and none was cancelled." : ", and ",
  ];
  if (cancelled.cur > 0) {
    parts.push({ b: countFormat(cancelled.cur) }, ` ${cancelled.cur === 1 ? "was" : "were"} cancelled (${fmtPct(cancelled.cur / bookings.cur)}).`);
  }
  const top = v.destinations[0];
  if (top && top.cur > 0) parts.push(` ${top.label} drew the most travelers.`);
  return parts;
}

let ledeTimer = 0;
function renderLede() {
  const parts = ledeParts(view);
  const node = $("#dash-lede");
  node.replaceChildren(...parts.map((p) => (typeof p === "string" ? p : el("b", null, p.b))));
  // Screen readers: read the sentence only after the admin stops clicking
  const text = parts.map((p) => (typeof p === "string" ? p : p.b)).join("");
  window.clearTimeout(ledeTimer);
  ledeTimer = window.setTimeout(() => ($("#dash-lede-sr").textContent = text), firstRender ? 0 : 700);
}

/* =========================================
   Filters
   ========================================= */
const CHECK = "m3.5 8.4 3 3 6-6.6";

function renderFilters() {
  const presets = $("#period-presets");
  presets.replaceChildren(
    ...PRESETS.map((p) => {
      const btn = el("button", null, p.label);
      btn.type = "button";
      btn.title = p.hint;
      btn.setAttribute("aria-pressed", String(state.preset === p.id));
      btn.addEventListener("click", () => update(() => (state.preset = p.id)));
      return btn;
    })
  );

  const chips = $("#status-chips");
  const chip = (label, count, on, onClick) => {
    const btn = el("button", `chip${on ? " is-on" : ""}`);
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(on));
    if (on && label !== "All") {
      const icon = svg("svg", { viewBox: "0 0 16 16", width: 13, height: 13, "aria-hidden": "true" });
      icon.append(svg("path", { d: CHECK }));
      btn.append(icon);
    }
    btn.append(label, el("span", "chip-n", countFormat(count)));
    btn.addEventListener("click", onClick);
    return btn;
  };
  chips.replaceChildren(
    chip("All", view.curAll.length, state.statuses.length === 0, () => update(() => (state.statuses = []))),
    ...STATUSES.map((s) =>
      chip(s, view.curAll.filter((b) => b.status === s).length, state.statuses.includes(s), () =>
        update(() => {
          const next = state.statuses.includes(s) ? state.statuses.filter((x) => x !== s) : [...state.statuses, s];
          // All three chosen = the same as "All"
          state.statuses = next.length === STATUSES.length ? [] : STATUSES.filter((x) => next.includes(x));
        })
      )
    )
  );

  $("#range-text").textContent = fmtRange(view.from, view.to);
  $("#range-note").textContent = ` · ${view.days} days, set against the same dates a year before`;
  $("#filters-reset").hidden = state.preset === "year" && state.statuses.length === 0;
}

$("#filters-reset").addEventListener("click", () =>
  update(() => {
    state.preset = "year";
    state.statuses = [];
  })
);

/* =========================================
   KPI cards
   ========================================= */
const shownValue = {}; // the number each card shows now (the next count starts from it)

function sparkline(values, lit) {
  const pts = resample(values, 48);
  const peak = Math.max(1e-6, ...pts);
  const xs = pts.map((_, i) => (i / (pts.length - 1)) * 100);
  const ys = pts.map((v) => 28 - (v / peak) * 24); // the flat line stays visible above the bottom edge
  const line = linePath(xs, ys);
  const box = svg("svg", { viewBox: "0 0 100 32", preserveAspectRatio: "none", class: `spark${lit ? " is-lit" : ""}` });
  box.append(
    svg("path", { d: `${line}L100,32L0,32Z`, class: "spark-fill" }),
    svg("path", { d: line, class: "spark-line", "vector-effect": "non-scaling-stroke" })
  );
  return box;
}

function kpiContext(id) {
  const { totals, curAll } = view;
  const chosen = state.statuses.length ? state.statuses : STATUSES;
  const inPeriod = curAll.filter((b) => chosen.includes(b.status));
  const active = inPeriod.filter((b) => ACTIVE.includes(b.status)).length;
  switch (id) {
    case "revenue":
      return "from Confirmed bookings";
    case "bookings":
      return `${countFormat(active)} active`;
    case "travelers":
      return "in active bookings";
    case "cancelled":
      return totals.bookings.cur > 0 ? `${fmtPct(totals.cancelled.cur / totals.bookings.cur)} of bookings` : "no bookings";
  }
}

function renderKpis() {
  for (const id of METRIC_ORDER) {
    const card = $(`#kpi-${id}`);
    const on = state.metric === id;
    card.classList.toggle("is-on", on);
    card.setAttribute("aria-pressed", String(on));

    const { cur, prev } = view.totals[id];
    const format = METRICS[id].format;
    const valueEl = $("[data-value]", card);
    const real = el("span", "sr-only", format(cur));
    const shown = el("span", "count-up");
    shown.setAttribute("aria-hidden", "true");
    valueEl.replaceChildren(real, shown);
    countTo(shown, shownValue[id] ?? 0, cur, format);
    shownValue[id] = cur;

    $("[data-foot]", card).replaceChildren(delta(cur, prev, METRICS[id].invert), el("span", null, kpiContext(id)));
    $("[data-spark]", card).replaceChildren(sparkline(view.rolling[id].cur, on));
  }
}

document.querySelectorAll(".kpi-card").forEach((card) =>
  card.addEventListener("click", () => {
    if (!view) return; // still loading
    state.metric = card.dataset.metric;
    renderKpis();
    renderTrend();
  })
);

/* =========================================
   Trend chart (SVG line chart)
   ========================================= */
const trend = { hover: null, hideTimer: 0 };

/** Date labels under the chart: months, half months, Mondays or days, never closer than 62px. */
function dateTicks(from, n, innerWidth) {
  const all = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(from, i);
    const day = d.getDate();
    const mon = MONTHS[d.getMonth()];
    if (n > 110) {
      if (day === 1) all.push({ i, label: d.getMonth() === 0 ? `${mon} ${d.getFullYear()}` : mon });
    } else if (n > 45) {
      if (day === 1 || day === 15) all.push({ i, label: `${day} ${mon}` });
    } else if (n > 14) {
      if (d.getDay() === 1) all.push({ i, label: `${day} ${mon}` });
    } else {
      all.push({ i, label: `${day} ${mon}` });
    }
  }
  const kept = [];
  let lastX = -Infinity;
  for (const t of all) {
    const x = n > 1 ? (t.i / (n - 1)) * innerWidth : 0;
    if (x - lastX < 62) continue;
    kept.push(t);
    lastX = x;
  }
  return kept;
}

function renderTrend() {
  const id = state.metric;
  const cfg = METRICS[id];
  $("#trend-title").textContent = cfg.chart;

  const body = $("#panel-trend [data-body]");
  const width = Math.round(body.getBoundingClientRect().width);
  if (width === 0) return;

  const { cur, prev } = view.rolling[id];
  const n = cur.length;
  const compact = width < 560;
  const height = compact ? 240 : 310;
  const m = { t: 14, r: 10, b: 30, l: compact ? 44 : 58 };
  const iw = Math.max(40, width - m.l - m.r);
  const ih = height - m.t - m.b;
  const base = m.t + ih;

  const peak = Math.max(0, ...cur, ...prev);
  const ticks = niceTicks(peak, 4);
  const top = ticks[ticks.length - 1];
  const px = (i) => m.l + (n > 1 ? (i / (n - 1)) * iw : iw / 2);
  const py = (v) => base - (Math.max(0, v) / top) * ih;

  const chart = svg("svg", { width, height, class: "trend-svg", "aria-hidden": "true" });

  // Light gradient under the line
  const defs = svg("defs");
  const grad = svg("linearGradient", { id: "trend-fill", x1: 0, y1: 0, x2: 0, y2: 1 });
  grad.append(
    svg("stop", { offset: "0%", "stop-color": "var(--teal)", "stop-opacity": 0.28 }),
    svg("stop", { offset: "100%", "stop-color": "var(--teal)", "stop-opacity": 0 })
  );
  defs.append(grad);
  chart.append(defs);

  // Horizontal grid lines with values on the left
  for (const t of ticks) {
    const y = py(t);
    chart.append(
      svg("line", { x1: m.l, x2: m.l + iw, y1: y, y2: y, class: t === 0 ? "grid-line grid-line--zero" : "grid-line" })
    );
    const label = svg("text", { x: m.l - 8, y, dy: "0.32em", "text-anchor": "end", class: "axis-label" });
    label.textContent = cfg.axis(t);
    chart.append(label);
  }

  // Dates under the chart
  for (const t of dateTicks(view.from, n, iw)) {
    const label = svg("text", { x: px(t.i), y: base + 20, "text-anchor": "middle", class: "axis-label" });
    label.textContent = t.label;
    chart.append(label);
  }

  // The lines: this year (full, with the gradient) and the year before (dashed)
  const xs = cur.map((_, i) => px(i));
  const line = linePath(xs, cur.map(py));
  const ghost = linePath(xs, prev.map(py));
  chart.append(
    svg("path", { d: `${line}L${m.l + iw},${base}L${m.l},${base}Z`, fill: "url(#trend-fill)" }),
    svg("path", { d: ghost, class: "trend-ghost" }),
    svg("path", { d: line, class: "trend-line" })
  );

  // The reading: a vertical line and two dots for the day under the pointer
  const readout = svg("g", { class: "trend-readout" });
  const cross = svg("line", { y1: m.t, y2: base, class: "trend-cross" });
  const dotPrev = svg("circle", { r: 3.5, class: "trend-dot-prev" });
  const dotCur = svg("circle", { r: 4.5, class: "trend-dot" });
  readout.append(cross, dotPrev, dotCur);
  chart.append(readout);

  // An invisible box that follows the pointer
  const hit = svg("rect", { x: m.l, y: m.t, width: iw, height: ih, fill: "transparent", class: "trend-hit" });
  chart.append(hit);

  // Box around the chart: keyboard focus (arrow keys read it day by day)
  const busiest = Math.max(0, ...cur);
  const box = el("div", "trend-box");
  box.tabIndex = 0;
  box.setAttribute("role", "group");
  box.setAttribute(
    "aria-label",
    `${cfg.chart}, ${fmtDay(view.from, { year: true })} to ${fmtDay(view.to, { year: true })}. ` +
      `The busiest seven days: ${shortOf(id)(busiest)}. Use the left and right arrow keys to read it day by day.`
  );
  box.append(chart);
  if (peak === 0) box.append(el("p", "trend-empty", cfg.empty));

  // Tooltip
  const tip = el("div", "chart-tip");
  tip.setAttribute("aria-hidden", "true");
  const live = el("p", "sr-only");
  live.setAttribute("aria-live", "polite");

  const show = (i, announce) => {
    trend.hover = i;
    const day = addDays(view.from, i);
    const x = px(i);
    readout.classList.add("is-on");
    cross.setAttribute("x1", x);
    cross.setAttribute("x2", x);
    dotCur.setAttribute("cx", x);
    dotCur.setAttribute("cy", py(cur[i]));
    dotPrev.setAttribute("cx", x);
    dotPrev.setAttribute("cy", py(prev[i]));

    const rows = el("div", "tip-grid");
    rows.append(
      el("span", "key-line"),
      el("span", null, "This year"),
      el("span", "tip-num", shortOf(id)(cur[i])),
      el("span", "key-dash"),
      el("span", null, "Year before"),
      el("span", null, shortOf(id)(prev[i]))
    );
    const foot = el("div", "tip-foot", "Change");
    foot.append(delta(cur[i], prev[i], cfg.invert));
    tip.replaceChildren(el("p", "tip-kicker", "Seven days to"), el("p", "tip-title", fmtDay(day, { weekday: true, year: true })), rows, foot);

    const tipWidth = 216;
    const left = compact ? x - tipWidth / 2 : x + 14 + tipWidth > width ? x - 14 - tipWidth : x + 14;
    tip.style.transform = `translate(${Math.round(clamp(left, 0, width - tipWidth))}px, ${m.t}px)`;
    tip.classList.add("is-on");

    if (announce) {
      live.textContent = `Seven days to ${fmtDay(day, { weekday: true })}: ${shortOf(id)(cur[i])} this year, ${shortOf(id)(prev[i])} the year before.`;
    }
  };
  const hide = () => {
    trend.hover = null;
    readout.classList.remove("is-on");
    tip.classList.remove("is-on");
    live.textContent = "";
  };

  const indexAt = (e) => {
    const r = hit.getBoundingClientRect();
    return clamp(Math.round(((e.clientX - r.left) / r.width) * (n - 1)), 0, n - 1);
  };
  const scrub = (e) => {
    window.clearTimeout(trend.hideTimer);
    show(indexAt(e), false);
  };
  hit.addEventListener("pointerdown", scrub);
  hit.addEventListener("pointermove", scrub);
  hit.addEventListener("pointerleave", (e) => {
    window.clearTimeout(trend.hideTimer);
    // On a touch screen keep the tooltip a moment, so the finger does not hide it at once
    if (e.pointerType === "touch") trend.hideTimer = window.setTimeout(hide, 2600);
    else hide();
  });

  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return hide();
    const steps = { ArrowLeft: -1, ArrowRight: 1, Home: -n, End: n };
    const step = steps[e.key];
    if (!step) return;
    e.preventDefault();
    const by = e.shiftKey && Math.abs(step) === 1 ? step * 7 : step; // Shift + arrow = a week
    show(clamp((trend.hover ?? n - 1) + by, 0, n - 1), true);
  });
  box.addEventListener("focus", () => {
    if (box.matches(":focus-visible")) show(trend.hover ?? n - 1, true);
  });
  box.addEventListener("blur", hide);

  const wrap = el("div", "trend-chart");
  wrap.append(box, tip, live);
  body.replaceChildren(wrap);
}

// Redraw the chart when its width changes (window resize, phone turned)
let lastTrendWidth = 0;
new ResizeObserver(([entry]) => {
  const w = Math.round(entry.contentRect.width);
  if (!view || w === lastTrendWidth) return;
  lastTrendWidth = w;
  renderTrend();
}).observe($("#panel-trend [data-body]"));

/* =========================================
   Donut: bookings per status (SVG)
   ========================================= */
const STATUS_COLORS = {
  Pending: "var(--sun-dark)", // strong yellow (the Pending badge uses the light --sun)
  Confirmed: "var(--teal)",
  Cancelled: "var(--error)",
};
const donut = { pinned: null, hot: null };
const D_SIZE = 200;
const D_C = D_SIZE / 2;
const R_OUT = 92;
const R_IN = 64;

function sector(a0, a1, rOut) {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const pt = (r, a) => `${(D_C + r * Math.cos(a)).toFixed(2)},${(D_C + r * Math.sin(a)).toFixed(2)}`;
  return `M${pt(rOut, a0)}A${rOut},${rOut} 0 ${large} 1 ${pt(rOut, a1)}L${pt(R_IN, a1)}A${R_IN},${R_IN} 0 ${large} 0 ${pt(R_IN, a0)}Z`;
}

function renderDonut() {
  const items = view.statuses;
  const total = items.reduce((s, i) => s + i.cur, 0);
  const share = (v) => (total > 0 ? fmtPct(v / total) : "—");

  const ring = el("div", "donut-ring");
  const center = el("div", "donut-center");
  center.setAttribute("aria-hidden", "true");
  const legend = el("ul", "donut-legend");

  // The ring: one SVG path per status, made once; paint() only changes their size and color
  const chart = svg("svg", {
    width: D_SIZE,
    height: D_SIZE,
    viewBox: `0 0 ${D_SIZE} ${D_SIZE}`,
    class: firstRender ? "donut--draw" : "",
    role: "img",
    "aria-label":
      total > 0
        ? `${plural(total, "booking")}: ` + items.map((i) => `${i.label} ${i.cur} (${share(i.cur)})`).join(", ")
        : "No bookings in this period",
  });
  if (total === 0) {
    chart.append(svg("circle", { cx: D_C, cy: D_C, r: (R_OUT + R_IN) / 2, fill: "none", "stroke-width": R_OUT - R_IN, class: "donut-empty" }));
  }
  let angle = -Math.PI / 2;
  const arcs = items.map((it, i) => {
    const sweep = total > 0 ? Math.min((it.cur / total) * Math.PI * 2, Math.PI * 2 - 0.001) : 0;
    const a0 = angle;
    angle += sweep;
    if (sweep < 0.004) return null;
    const pad = sweep > 0.1 && sweep < Math.PI * 2 - 0.01 ? 0.012 : 0; // a thin white gap between slices
    const path = svg("path", { fill: STATUS_COLORS[it.label], class: "donut-arc" });
    path.addEventListener("pointerenter", () => setHot(i));
    path.addEventListener("pointerleave", () => setHot(null));
    path.addEventListener("click", () => setPinned(i));
    chart.append(path);
    return { path, a0: a0 + pad, a1: angle - pad };
  });
  ring.append(chart, center);

  const paint = () => {
    const active = donut.hot ?? donut.pinned;
    arcs.forEach((arc, i) => {
      if (!arc) return;
      arc.path.setAttribute("d", sector(arc.a0, arc.a1, active === i ? R_OUT + 5 : R_OUT));
      arc.path.classList.toggle("is-dim", active !== null && active !== i);
    });

    const focus = active !== null ? items[active] : null;
    center.replaceChildren(
      el("span", "donut-caption", focus ? focus.label : "All bookings"),
      el("span", "donut-total", countFormat(focus ? focus.cur : total)),
      el("span", "donut-caption", total === 0 ? "none made" : focus ? `${share(focus.cur)} of bookings` : "in this period")
    );

    legend.querySelectorAll(".legend-btn").forEach((btn, i) => {
      btn.classList.toggle("is-on", active === i);
      btn.classList.toggle("is-dim", active !== null && active !== i);
      btn.setAttribute("aria-pressed", String(donut.pinned === i));
    });
  };
  const setHot = (i) => {
    donut.hot = i;
    paint();
  };
  const setPinned = (i) => {
    donut.pinned = donut.pinned === i ? null : i;
    paint();
  };

  items.forEach((it, i) => {
    const li = el("li");
    const btn = el("button", "legend-btn");
    btn.type = "button";
    btn.title = `Year before: ${countFormat(it.prev)}`;
    const dot = el("span", "legend-dot");
    dot.style.background = STATUS_COLORS[it.label];
    dot.setAttribute("aria-hidden", "true");
    btn.append(dot, el("span", "legend-name", it.label), el("span", "legend-count", countFormat(it.cur)), el("span", "legend-percent", share(it.cur)));
    btn.addEventListener("click", () => setPinned(i));
    btn.addEventListener("pointerenter", () => setHot(i));
    btn.addEventListener("pointerleave", () => setHot(null));
    btn.addEventListener("focus", () => setHot(i));
    btn.addEventListener("blur", () => setHot(null));
    li.append(btn);
    legend.append(li);
  });

  paint();
  const wrap = el("div", "donut-chart");
  wrap.append(ring, legend);
  setPanel("panel-status", wrap);
}

/* =========================================
   Bars: most booked tours (this year = bar, year before = a thin mark)
   ========================================= */
function renderTours() {
  const items = view.tours;
  if (items.length === 0) {
    setPanel("panel-tours", emptyText("No active bookings in this period."));
    return;
  }
  const peak = Math.max(1, ...items.map((t) => Math.max(t.cur, t.prev)));
  const list = el("ul", `bar-list${firstRender ? " is-growing" : ""}`);
  items.forEach((t, index) => {
    const row = el("li", "bar-row");
    row.style.setProperty("--row", index);
    const track = el("span", "bar-track");
    track.setAttribute("aria-hidden", "true");
    const fill = el("span", "bar-fill");
    fill.style.width = `${(t.cur / peak) * 100}%`;
    track.append(fill);
    if (t.prev > 0) {
      const mark = el("span", "bar-mark");
      mark.style.left = `calc(${(t.prev / peak) * 100}% - 1px)`;
      track.append(mark);
    }
    const nums = el("span", "bar-nums");
    nums.append(el("span", "bar-value", countFormat(t.cur)), el("span", "bar-delta", signedPct(t.cur, t.prev)));
    nums.setAttribute("aria-hidden", "true");
    row.append(
      el("span", "bar-label", t.label),
      track,
      nums,
      el("span", "sr-only", `: ${plural(t.cur, "booking")} this period, ${countFormat(t.prev)} in the year before.`)
    );
    list.append(row);
  });
  setPanel("panel-tours", list);
}

/* =========================================
   Columns: travelers per destination (this year and the year before)
   ========================================= */
function renderDestinations() {
  const items = view.destinations;
  if (items.length === 0) {
    setPanel("panel-destinations", emptyText("No travelers in this period."));
    return;
  }
  const ticks = niceTicks(Math.max(...items.map((d) => Math.max(d.cur, d.prev))), 4);
  const top = ticks[ticks.length - 1];
  const tall = (v) => `${v > 0 ? Math.max(1.5, (v / top) * 100) : 0}%`;

  const plot = el("div", `col-plot${firstRender ? " is-growing" : ""}`);
  for (const t of ticks) {
    const tick = el("div", `col-tick${t === 0 ? " is-zero" : ""}`);
    tick.setAttribute("aria-hidden", "true");
    tick.style.bottom = `${(t / top) * 100}%`;
    tick.append(el("span", "col-tick-label", countFormat(t)), el("span", "col-tick-line"));
    plot.append(tick);
  }
  const cols = el("ul", "col-list");
  const labels = el("ul", "col-labels");
  labels.setAttribute("aria-hidden", "true");
  items.forEach((d, index) => {
    const li = el("li", "col");
    li.style.setProperty("--row", index);
    li.title = `${d.label}: ${plural(d.cur, "traveler")}, year before ${countFormat(d.prev)}`;
    const barCur = el("span", "col-bar");
    barCur.style.height = tall(d.cur);
    const barPrev = el("span", "col-bar col-bar--prev");
    barPrev.style.height = tall(d.prev);
    barCur.setAttribute("aria-hidden", "true");
    barPrev.setAttribute("aria-hidden", "true");
    li.append(barCur, barPrev, el("span", "sr-only", `${d.label}: ${plural(d.cur, "traveler")} this period, ${countFormat(d.prev)} in the year before.`));
    cols.append(li);
    const name = el("li", null, d.label.split(",")[0]); // only the place name, the country is in the tooltip
    name.title = d.label;
    labels.append(name);
  });
  plot.append(cols);

  const wrap = el("div", "col-chart");
  wrap.append(plot, labels);
  setPanel("panel-destinations", wrap);
}

/* =========================================
   Table: the period's bookings
   ========================================= */
const PAGE = 10;
const COLUMNS = [
  { key: "customer", label: "Customer", first: 1 },
  { key: "tour", label: "Tour", first: 1 },
  { key: "travelers", label: "Travelers", right: true, first: -1 },
  { key: "total", label: "Total", right: true, first: -1 },
  { key: "created", label: "Booked on", first: -1 },
  { key: "status", label: "Status", first: 1 },
];
const customerOf = (b) => b.customer?.full_name || "Unknown customer";
const SORTERS = {
  customer: (a, b) => customerOf(a).localeCompare(customerOf(b)),
  tour: (a, b) => (a.tour?.title || "").localeCompare(b.tour?.title || ""),
  travelers: (a, b) => Number(a.travelers ?? 0) - Number(b.travelers ?? 0),
  total: (a, b) => money(a.total_price) - money(b.total_price),
  created: (a, b) => a.created_at.localeCompare(b.created_at),
  status: (a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status),
};

function sortGlyph(dir) {
  const glyph = svg("svg", { viewBox: "0 0 8 12", width: 8, height: 12, class: "sort-glyph", "aria-hidden": "true" });
  glyph.append(svg("path", { d: "M4 1 7 5H1Z", class: dir === 1 ? "is-on" : "" }), svg("path", { d: "M4 11 1 7h6Z", class: dir === -1 ? "is-on" : "" }));
  return glyph;
}

function renderTable() {
  $("#table-tools").hidden = false;
  const q = table.query.trim().toLowerCase();
  const matched = q
    ? view.rows.filter((b) =>
        `${customerOf(b)} ${b.tour?.title || ""} ${destinationLabel(b.tour?.destination)}`.toLowerCase().includes(q)
      )
    : view.rows;

  // The status buttons with how many bookings each has
  const counts = { all: matched.length };
  for (const s of STATUSES) counts[s] = matched.filter((b) => b.status === s).length;
  $("#table-status").replaceChildren(
    ...["all", ...STATUSES].map((s) => {
      const btn = el("button", null, s === "all" ? "All" : s);
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(table.status === s));
      btn.append(el("span", "chip-n", countFormat(counts[s])));
      btn.addEventListener("click", () => {
        table.status = s;
        table.page = 0;
        renderTable();
      });
      return btn;
    })
  );

  const list = (table.status === "all" ? [...matched] : matched.filter((b) => b.status === table.status)).sort(
    (a, b) => SORTERS[table.sort.key](a, b) * table.sort.dir || b.created_at.localeCompare(a.created_at)
  );
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  table.page = Math.min(table.page, pages - 1);
  const visible = list.slice(table.page * PAGE, table.page * PAGE + PAGE);
  const filtered = q !== "" || table.status !== "all";

  const tbl = el("table", "latest-table bookings-table");
  tbl.append(el("caption", "sr-only", "Bookings of the chosen period, with customer, tour, travelers, total, booking date and status"));
  const headRow = el("tr");
  COLUMNS.forEach((c) => {
    const th = el("th", c.right ? "is-number" : null);
    th.scope = "col";
    const on = table.sort.key === c.key;
    th.setAttribute("aria-sort", on ? (table.sort.dir === 1 ? "ascending" : "descending") : "none");
    const btn = el("button", `sort-btn${on ? " is-on" : ""}`, c.label);
    btn.type = "button";
    btn.append(sortGlyph(on ? table.sort.dir : 0));
    btn.addEventListener("click", () => {
      table.sort = on ? { key: c.key, dir: -table.sort.dir } : { key: c.key, dir: c.first };
      table.page = 0;
      renderTable();
    });
    th.append(btn);
    headRow.append(th);
  });
  const head = el("thead");
  head.append(headRow);
  tbl.append(head);

  const body = el("tbody");
  visible.forEach((b) => {
    const row = el("tr");
    // data-label: the column name shown on phones, where each row becomes a small card
    const cell = (label, content, className) => {
      const td = el("td", className);
      td.dataset.label = label;
      if (typeof content === "string") td.textContent = content;
      else td.append(...content);
      row.append(td);
    };
    cell("Customer", customerOf(b), "latest-name");
    cell("Tour", [el("span", "cell-main", b.tour?.title || "Tour"), el("span", "cell-sub", destinationLabel(b.tour?.destination))]);
    cell("Travelers", countFormat(Number(b.travelers ?? 0)), "is-number");
    cell("Total", moneyFormat(money(b.total_price)), "is-number");
    cell("Booked on", fmtDay(new Date(b.created_at), { year: true }), "latest-date");
    cell("Status", [statusBadge(b.status)]);
    body.append(row);
  });
  tbl.append(body);

  const wrap = el("div", "table-wrap");
  wrap.append(tbl);

  if (list.length === 0) {
    const empty = el("div", "table-empty");
    empty.append(
      el("p", "table-empty-title", "No booking matches"),
      el(
        "p",
        null,
        filtered
          ? "Nothing matches the search and status you chose. Clear them to see every booking of the period."
          : "No bookings fall within the filters above."
      )
    );
    if (filtered) {
      const clear = el("button", "btn btn-small btn-ghost", "Clear search and status");
      clear.type = "button";
      clear.addEventListener("click", () => {
        table.query = "";
        table.status = "all";
        table.page = 0;
        $("#table-query").value = "";
        renderTable();
      });
      empty.append(clear);
    }
    wrap.append(empty);
  }

  // Footer: "1–10 of 12 bookings" and the page buttons
  const foot = el("div", "table-foot");
  const count = el(
    "p",
    "table-count",
    list.length === 0
      ? "No bookings"
      : `${table.page * PAGE + 1}–${table.page * PAGE + visible.length} of ${plural(list.length, "booking")}`
  );
  count.setAttribute("aria-live", "polite");
  const pager = el("div", "table-pages");
  const pageBtn = (label, disabled, to) => {
    const btn = el("button", "pager-btn", label);
    btn.type = "button";
    btn.disabled = disabled;
    btn.addEventListener("click", () => {
      table.page = to;
      renderTable();
    });
    return btn;
  };
  pager.append(
    el("span", "table-page-n", `Page ${table.page + 1} of ${pages}`),
    pageBtn("Previous", table.page === 0, table.page - 1),
    pageBtn("Next", table.page >= pages - 1, table.page + 1)
  );
  foot.append(count, pager);

  setPanel("panel-bookings", wrap, foot);
}

$("#table-query").addEventListener("input", (e) => {
  table.query = e.target.value;
  table.page = 0;
  if (view) renderTable();
});

/* =========================================
   Draw everything
   ========================================= */
function renderAll() {
  view = buildView();
  renderLede();
  renderFilters();
  renderKpis();
  renderTrend();
  renderDonut();
  renderTours();
  renderDestinations();
  renderTable();
  firstRender = false;
}

/** Change the filters, then draw everything again. */
function update(change) {
  change();
  donut.pinned = null;
  donut.hot = null;
  table.page = 0;
  renderAll();
}

/* =========================================
   Load
   ========================================= */
function showError() {
  messageEl.textContent = "Could not load the dashboard. Please try again later.";
  messageEl.hidden = false;
  METRIC_ORDER.forEach((id) => ($(`#kpi-${id} [data-value]`).textContent = LOAD_ERROR));
  ["panel-trend", "panel-status", "panel-tours", "panel-destinations", "panel-bookings"].forEach((id) =>
    setPanel(id, emptyText(LOAD_ERROR))
  );
  $("#period-presets").replaceChildren();
  $("#status-chips").replaceChildren();
}

async function loadBookings() {
  const { data, error } = await supabase
    .from("bookings")
    .select(BOOKING_COLUMNS)
    .order("created_at", { ascending: false }); // newest first

  if (error) {
    console.error("Could not load bookings for the dashboard:", error);
    showError();
    return;
  }
  // The local day each booking was made
  ALL = data.map((b) => ({ ...b, day: dayKey(new Date(b.created_at)) }));
  renderAll();
}

/* =========================================
   Start
   ========================================= */
function showStatus(text, link) {
  dashboardEl.hidden = true; // no skeletons for someone who will not see the dashboard
  liveEl.textContent = "";
  statusEl.replaceChildren(el("p", null, text));
  if (link) statusEl.append(link);
  statusEl.hidden = false;
}

async function start(user) {
  // Is this user an admin? (RLS lets every user read their own profile)
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Could not read the profile:", error);
    showStatus("Could not load the dashboard. Please try again later.");
    return;
  }

  if (!profile || profile.role !== "admin") {
    const back = el("a", "btn btn-small", "Back to home");
    back.href = "/";
    showStatus("You do not have access to this page.", back);
    return;
  }

  showGreeting(profile.full_name);
  tabsEl.hidden = false;
  await loadBookings();
  dashboardEl.setAttribute("aria-busy", "false");
  liveEl.textContent = "Dashboard loaded.";
}

// Not logged in? Go to the login page before any data is loaded.
const { data: sessionData } = await supabase.auth.getSession();
if (!sessionData.session) {
  window.location.replace("/login.html");
} else {
  // Log out (here or in another tab) -> home page
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") window.location.replace("/");
  });

  start(sessionData.session.user).catch((err) => {
    console.error(err);
    showStatus("Could not load the dashboard. Please try again later.");
  });
}
