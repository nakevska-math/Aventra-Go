/* =========================================
   Aventra Go — Admin dashboard (Overview tab)
   Shows the agency's key numbers to an admin: 4 number cards and
   4 small sections (bookings per status, travelers per destination,
   most booked tours, latest bookings). It only reads data.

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
   ========================================= */

import { supabase } from "./supabaseClient.js";

const $ = (sel, ctx = document) => ctx.querySelector(sel);

const statusEl = $("#dashboard-status");
const messageEl = $("#dashboard-message");
const dashboardEl = $("#dashboard");
const tabsEl = $("#admin-tabs");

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

/* ---------- Cards and sections ---------- */
function setCard(id, text) {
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
 * rows: [{ label (string or element), value (number), valueText, note, barClass }]
 * The longest bar is the largest value in this list; 0 has no bar.
 */
function barList(rows) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  const list = el("ul", "bar-list");
  rows.forEach((row) => {
    const item = el("li", "bar-row");

    const label = el("div", "bar-label");
    if (typeof row.label === "string") label.textContent = row.label;
    else label.append(row.label);
    if (row.note) label.append(el("span", "bar-note", row.note));

    const track = el("div", "bar-track");
    track.setAttribute("aria-hidden", "true"); // the number next to it says the same
    const fill = el("span", `bar-fill${row.barClass ? ` ${row.barClass}` : ""}`);
    fill.style.width = max > 0 ? `${(row.value / max) * 100}%` : "0%";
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
  setCard("card-revenue", priceFormat.format(revenue));
}

/* Cards: Active bookings = count of Pending + Confirmed; Travelers = their travelers */
function renderActive(bookings) {
  const active = bookings.filter((b) => ACTIVE.includes(b.status));
  setCard("card-active", active.length.toLocaleString("en-IE"));
  const travelers = active.reduce((sum, b) => sum + Number(b.travelers ?? 0), 0);
  setCard("card-travelers", travelers.toLocaleString("en-IE"));
}

/* Section: Bookings per status (always all three, also 0) */
function renderPerStatus(bookings) {
  const rows = STATUSES.map((status) => ({
    label: statusBadge(status),
    value: bookings.filter((b) => b.status === status).length,
    barClass: `bar-fill--${status.toLowerCase()}`,
  }));
  setPanel("panel-status", barList(rows));
}

/* Section: Travelers per destination (active bookings only) */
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

  setPanel("panel-destinations", rows.length ? barList(rows) : emptyText("No travelers yet."));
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

  const rows = top.map((t) => ({
    label: t.title,
    note: plural(t.travelers, "traveler"),
    value: t.count,
  }));
  setPanel("panel-tours", rows.length ? barList(rows) : emptyText("No bookings yet."));
}

/* Section: Latest bookings (5 newest, any status) */
function renderLatest(bookings) {
  const latest = bookings.slice(0, 5); // already sorted newest first
  if (latest.length === 0) {
    setPanel("panel-latest", emptyText("There are no bookings yet."));
    return;
  }

  const list = el("ul", "latest-list");
  latest.forEach((b) => {
    const item = el("li", "latest-row");
    const text = el("div", "latest-text");
    text.append(
      el("p", "latest-name", (b.customer && b.customer.full_name) || "Unknown customer"),
      el("p", "latest-tour", (b.tour && b.tour.title) || "Tour"),
      el(
        "p",
        "latest-meta",
        `${plural(Number(b.travelers ?? 0), "traveler")} · ${priceFormat.format(money(b.total_price))} · ${dateFormat.format(new Date(b.created_at))}`
      )
    );
    item.append(text, statusBadge(b.status));
    list.append(item);
  });
  setPanel("panel-latest", list);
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
    ["card-revenue", "card-active", "card-travelers"].forEach((id) => setCard(id, LOAD_ERROR));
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
    setCard("card-tours", LOAD_ERROR);
    return;
  }
  setCard("card-tours", (count ?? 0).toLocaleString("en-IE"));
}

/* ---------- Start ---------- */
function showStatus(text, link) {
  statusEl.replaceChildren(el("p", null, text));
  if (link) statusEl.append(link);
  statusEl.hidden = false;
}

async function start(user) {
  // Is this user an admin? (RLS lets every user read their own profile)
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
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

  statusEl.hidden = true;
  tabsEl.hidden = false;
  dashboardEl.hidden = false;
  await Promise.all([loadBookings(), loadToursCount()]);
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
