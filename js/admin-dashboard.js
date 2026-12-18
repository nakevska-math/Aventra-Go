/* =========================================
   Aventra Go — Admin dashboard (Overview tab)
   Shows the agency's key numbers to an admin: 4 number cards and
   4 sections: CSS donut charts (bookings per status, travelers per
   destination), CSS bars (most booked tours) and a table
   (latest 5 bookings). It only reads data.

   Rules used for the numbers (spec/admin-dashboard.md):
   - Revenue: sum of total_price of Confirmed bookings (null counts as 0).
   - Active bookings: Pending + Confirmed. Cancelled is never active.
   - Travelers: sum of travelers of active bookings.

   Security lives in the database, not here:
   - RLS "Admins can read all bookings" / "Admins can read all profiles":
     only an admin gets every booking and every customer name. A customer
     who opens this page gets only their own rows, so nothing leaks.
   - RLS "Anyone can read tours" / "Anyone can read destinations".
   The role check below only shows a friendly "no access" message.

   Motion (design only, the numbers are the same): cards fade in one after
   another (CSS), numbers count up from 0, the donut draws itself and the
   bars grow (CSS). With prefers-reduced-motion the final values show at once.
   Screen readers always get the real number from a visually hidden span;
   only the visible copy (aria-hidden) is animated.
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

// Only the columns the dashboard needs (option B in the new-dashboard-card skill)
const BOOKING_COLUMNS =
  "id, tour_id, travelers, total_price, status, created_at, " +
  "customer:profiles(full_name), " +
  "tour:tours(title, destination_id, destination:destinations(name, country))";

/* ---------- Formatting helpers ---------- */
const priceFormat = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const todayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const countFormat = (n) => n.toLocaleString("en-IE");
const moneyFormat = (n) => priceFormat.format(n);

function plural(count, word) {
  return `${count.toLocaleString("en-IE")} ${word}${count === 1 ? "" : "s"}`;
}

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

const money = (value) => Number(value ?? 0); // total_price can be null -> 0

/* ---------- Motion ---------- */
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/**
 * Count the visible text of `node` up from 0 to `target` in about 1 second.
 * Ease-out: fast at the start, slow at the end. The last frame shows the
 * exact value (with cents for money).
 */
function countUp(node, target, format) {
  if (reducedMotion.matches || target === 0) {
    node.textContent = format(target);
    return;
  }
  const duration = 1000;
  const startTime = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
    node.textContent = format(t < 1 ? Math.round(target * eased) : target);
    if (t < 1) requestAnimationFrame(step);
  };
  node.textContent = format(0);
  requestAnimationFrame(step);
}

/**
 * A number for screen readers and eyes: the real value is in a visually
 * hidden span (read once, never changes), the animated copy is aria-hidden.
 */
function animatedNumber(value, format) {
  const wrap = document.createDocumentFragment();
  const real = el("span", "visually-hidden", format(value));
  const shown = el("span", "count-up");
  shown.setAttribute("aria-hidden", "true");
  wrap.append(real, shown);
  countUp(shown, value, format);
  return wrap;
}

/* ---------- Cards and sections ---------- */
function setCard(id, value, format = countFormat) {
  $(`#${id} [data-value]`).replaceChildren(animatedNumber(value, format));
}

function setCardText(id, text) {
  $(`#${id} [data-value]`).textContent = text;
}

function setPanel(id, ...children) {
  $(`#${id} [data-body]`).replaceChildren(...children);
}

function emptyText(text) {
  return el("p", "dash-empty", text);
}

/**
 * A list of rows with a CSS bar each.
 * rows: [{ label (string or element), value (number), valueText, note, color }]
 * The longest bar is the largest value in this list; 0 has no bar.
 */
function barList(rows) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  const list = el("ul", "bar-list");
  rows.forEach((row, index) => {
    const item = el("li", "bar-row");
    item.style.setProperty("--row", index); // the bars grow one after another (CSS)

    const label = el("div", "bar-label");
    if (typeof row.label === "string") label.textContent = row.label;
    else label.append(row.label);
    if (row.note) label.append(el("span", "bar-note", row.note));

    const track = el("div", "bar-track");
    track.setAttribute("aria-hidden", "true"); // the number next to it says the same
    const fill = el("span", "bar-fill");
    fill.style.width = max > 0 ? `${(row.value / max) * 100}%` : "0%";
    if (row.color) fill.style.background = row.color;
    track.append(fill);

    item.append(label, track, el("span", "bar-value", row.valueText ?? row.value.toLocaleString("en-IE")));
    list.append(item);
  });
  return list;
}

function statusBadge(status) {
  return el("span", `status-badge status-badge--${status.toLowerCase()}`, status);
}

/* Card: Revenue = sum of total_price, Confirmed bookings */
function renderRevenue(bookings) {
  const revenue = bookings
    .filter((b) => b.status === "Confirmed")
    .reduce((sum, b) => sum + money(b.total_price), 0);
  setCard("card-revenue", revenue, moneyFormat);
}

/* Cards: Active bookings = count of Pending + Confirmed; Travelers = their travelers */
function renderActive(bookings) {
  const active = bookings.filter((b) => ACTIVE.includes(b.status));
  setCard("card-active", active.length);
  const travelers = active.reduce((sum, b) => sum + Number(b.travelers ?? 0), 0);
  setCard("card-travelers", travelers);
}

/**
 * A donut (pie) chart made with CSS conic-gradient (no chart library).
 * rows: [{ label, value, color }]; every row gets a slice and a legend line
 * with its count and percentage. The class "donut--draw" makes CSS sweep the
 * ring in from 0 to 360 degrees; the total in the middle counts up.
 * word: "booking" / "traveler" (for the middle and for screen readers).
 */
function donutChart(rows, word, emptyLabel) {
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  const percent = (value) => (total > 0 ? Math.round((value / total) * 100) : 0);

  // The ring: each row gets a slice from "start%" to "end%" of the circle
  const donut = el("div", "donut donut--draw");
  if (total > 0) {
    let start = 0;
    const slices = rows.map((r) => {
      const end = start + (r.value / total) * 100;
      const slice = `${r.color} ${start}% ${end}%`;
      start = end;
      return slice;
    });
    donut.style.background = `conic-gradient(${slices.join(", ")})`;
  } else {
    donut.classList.add("donut--empty"); // grey ring when there is no data
  }
  // Screen readers hear the numbers instead of seeing the colors
  donut.setAttribute("role", "img");
  donut.setAttribute(
    "aria-label",
    total > 0
      ? `${plural(total, word)}: ` + rows.map((r) => `${r.label} ${r.value} (${percent(r.value)}%)`).join(", ")
      : emptyLabel
  );
  const center = el("div", "donut-center");
  center.setAttribute("aria-hidden", "true");
  const totalEl = el("span", "donut-total count-up");
  countUp(totalEl, total, countFormat);
  center.append(totalEl, el("span", "donut-caption", total === 1 ? word : `${word}s`));
  // The ring and the white centre are siblings, so only the ring sweeps in
  const ring = el("div", "donut-ring");
  ring.append(donut, center);

  // The legend: color dot, name, count and percentage
  const legend = el("ul", "donut-legend");
  rows.forEach((r) => {
    const item = el("li", "legend-row");
    const dot = el("span", "legend-dot");
    dot.style.background = r.color;
    item.append(
      dot,
      el("span", "legend-name", r.label),
      el("span", "legend-count", r.value.toLocaleString("en-IE")),
      el("span", "legend-percent", `${percent(r.value)}%`)
    );
    legend.append(item);
  });

  const chart = el("div", "donut-chart");
  chart.append(ring, legend);
  return chart;
}

/* Colors for the destination slices and the tour bars, all from the
   Aventra Go palette. More rows than colors -> the list starts again. */
const CHART_COLORS = [
  "var(--teal)",
  "var(--coral)",
  "var(--salmon)",
  "var(--sun-dark)",
  "var(--navy)",
  "var(--teal-dark)",
  "var(--rose)",
  "var(--aqua)",
];
const chartColor = (index) => CHART_COLORS[index % CHART_COLORS.length];

/* Section: Bookings per status. Always all three statuses, also 0. */
const STATUS_COLORS = {
  Pending: "var(--sun-dark)", // strong yellow (the Pending badge uses the light --sun)
  Confirmed: "var(--teal)",
  Cancelled: "var(--error)",
};

function renderPerStatus(bookings) {
  const rows = STATUSES.map((status) => ({
    label: status,
    value: bookings.filter((b) => b.status === status).length,
    color: STATUS_COLORS[status],
  }));
  setPanel("panel-status", donutChart(rows, "booking", "No bookings yet"));
}

/* Section: Travelers per destination (active bookings only), a pie chart */
function renderPerDestination(bookings) {
  const groups = new Map(); // destination_id (or "other") -> { label, value }
  bookings
    .filter((b) => ACTIVE.includes(b.status))
    .forEach((b) => {
      const tour = b.tour || {};
      const key = tour.destination_id || "other";
      const group = groups.get(key) || { label: destinationLabel(tour.destination), value: 0 };
      group.value += Number(b.travelers ?? 0);
      groups.set(key, group);
    });

  const rows = [...groups.values()]
    .filter((g) => g.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));

  // A pie chart: every destination is a slice with its own color
  rows.forEach((row, index) => (row.color = chartColor(index)));
  setPanel("panel-destinations", rows.length ? donutChart(rows, "traveler", "No travelers yet") : emptyText("No travelers yet."));
}

/* Section: Most booked tours (top 5 by active bookings) */
function renderTopTours(bookings) {
  const groups = new Map(); // tour_id -> { title, count, travelers }
  bookings
    .filter((b) => ACTIVE.includes(b.status))
    .forEach((b) => {
      const group = groups.get(b.tour_id) || { title: (b.tour && b.tour.title) || "Tour", count: 0, travelers: 0 };
      group.count += 1;
      group.travelers += Number(b.travelers ?? 0);
      groups.set(b.tour_id, group);
    });

  const top = [...groups.values()]
    .sort((a, b) => b.count - a.count || b.travelers - a.travelers || a.title.localeCompare(b.title))
    .slice(0, 5);

  const rows = top.map((t, index) => ({
    color: chartColor(index), // every tour has its own bar color
    label: t.title,
    note: plural(t.travelers, "traveler"),
    value: t.count,
  }));
  setPanel("panel-tours", rows.length ? barList(rows) : emptyText("No bookings yet."));
}

/* Section: Latest 5 bookings (any status), a small table */
function renderLatest(bookings) {
  const latest = bookings.slice(0, 5); // already sorted newest first
  if (latest.length === 0) {
    setPanel("panel-latest", emptyText("There are no bookings yet."));
    return;
  }

  const table = el("table", "latest-table");
  const headRow = el("tr");
  ["Customer", "Tour", "Travelers", "Total", "Date", "Status"].forEach((title) => {
    const th = el("th", null, title);
    th.scope = "col";
    headRow.append(th);
  });
  const head = el("thead");
  head.append(headRow);
  table.append(head);

  const body = el("tbody");
  latest.forEach((b) => {
    const row = el("tr");
    // data-label: the column name shown on phones, where each row becomes a small card
    const cell = (label, content, className) => {
      const td = el("td", className);
      td.dataset.label = label;
      if (typeof content === "string") td.textContent = content;
      else td.append(content);
      row.append(td);
    };
    cell("Customer", (b.customer && b.customer.full_name) || "Unknown customer", "latest-name");
    cell("Tour", (b.tour && b.tour.title) || "Tour");
    cell("Travelers", Number(b.travelers ?? 0).toLocaleString("en-IE"), "is-number");
    cell("Total", priceFormat.format(money(b.total_price)), "is-number");
    cell("Date", dateFormat.format(new Date(b.created_at)), "latest-date");
    cell("Status", statusBadge(b.status));
    body.append(row);
  });
  table.append(body);

  const wrap = el("div", "table-wrap");
  wrap.append(table);
  setPanel("panel-latest", wrap);
}

/* ---------- Load ---------- */
function showError() {
  messageEl.textContent = "Could not load the dashboard. Please try again later.";
  messageEl.hidden = false;
}

async function loadBookings() {
  const { data, error } = await supabase
    .from("bookings")
    .select(BOOKING_COLUMNS)
    .order("created_at", { ascending: false }); // newest first

  if (error) {
    console.error("Could not load bookings for the dashboard:", error);
    showError();
    ["card-revenue", "card-active", "card-travelers"].forEach((id) => setCardText(id, LOAD_ERROR));
    ["panel-status", "panel-destinations", "panel-tours", "panel-latest"].forEach((id) =>
      setPanel(id, emptyText(LOAD_ERROR))
    );
    return;
  }

  renderRevenue(data);
  renderActive(data);
  renderPerStatus(data);
  renderPerDestination(data);
  renderTopTours(data);
  renderLatest(data);
}

/* Card: Tours = number of rows in tours (option A: count only, no rows downloaded) */
async function loadToursCount() {
  const { count, error } = await supabase.from("tours").select("id", { count: "exact", head: true });
  if (error) {
    console.error("Could not count tours:", error);
    showError();
    setCardText("card-tours", LOAD_ERROR);
    return;
  }
  setCard("card-tours", count ?? 0);
}

/* ---------- Start ---------- */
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
  await Promise.all([loadBookings(), loadToursCount()]);
  dashboardEl.setAttribute("aria-busy", "false");
  liveEl.textContent = "Dashboard loaded.";
}

/* Greeting: "Welcome back, <first name>" and today's date */
function showGreeting(fullName) {
  const firstName = (fullName || "").trim().split(/\s+/)[0];
  $("#dash-greeting").textContent = firstName ? `Welcome back, ${firstName}` : "Welcome back";
  const today = new Date();
  const dateEl = $("#dash-date");
  dateEl.dateTime = today.toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
  dateEl.textContent = todayFormat.format(today);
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
