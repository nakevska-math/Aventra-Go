/* =========================================
   Aventra Go — destination flip cards on the home page
   Reads destinations and tours from Supabase and shows one card per
   destination in a grid. Front: photo, name, country, "From €...".
   Back (after a click, Enter or Space): the destination's tours, each
   with a "Book" button. Only one card is flipped at a time.
   Reading is allowed for everyone by the RLS policies
   "Anyone can read destinations" and "Anyone can read tours".
   ========================================= */

import { supabase } from "./supabaseClient.js";

const grid = document.getElementById("dest-grid");
const statusEl = document.getElementById("dest-status");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// The agency's destination photos. Used when a destination has no image_url
// in the database (or before 006_destination_cards.sql has been run).
const DEFAULT_IMAGES = {
  "Santorini": "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=800&q=70",
  "Kyoto": "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=800&q=70",
  "Bali": "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=800&q=70",
  "Swiss Alps": "https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=800&q=70",
  "Marrakech": "https://images.unsplash.com/photo-1597212618440-806262de4f6b?auto=format&fit=crop&w=800&q=70",
  "Patagonia": "https://images.unsplash.com/photo-1478827387698-1527781a4887?auto=format&fit=crop&w=800&q=70",
};

let openCard = null; // the card that shows its back, or null

/* ---------- Formatting helpers ---------- */
const priceFormat = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const fullDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

// "2027-06-12" -> Date at local midnight, so the day does not shift
function toDate(value) {
  return new Date(`${value}T00:00:00`);
}

// Today as "YYYY-MM-DD" in the user's own time zone (same rule as js/booking.js)
function todayString() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().split("T")[0];
}

// The tours table has start_date and days, but no end date:
// end = start + days - 1 (a 7-day tour from 12 Jun ends on 18 Jun)
function formatDates(tour) {
  if (!tour.start_date) return "Flexible dates";
  const start = toDate(tour.start_date);
  if (!tour.days || tour.days <= 1) return fullDate.format(start);
  const end = new Date(start);
  end.setDate(end.getDate() + tour.days - 1);
  const startText = start.getFullYear() === end.getFullYear() ? dayMonth.format(start) : fullDate.format(start);
  return `${startText} – ${fullDate.format(end)}`;
}

// Small helper: create an element with a class and text
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text; // text from the database is never run as HTML
  return node;
}

function showStatus(message) {
  statusEl.textContent = message;
  statusEl.hidden = false;
}

/* ---------- Flip ---------- */
function setFlipped(card, flipped, { moveFocus = true } = {}) {
  const front = card.querySelector(".flip-front");
  const back = card.querySelector(".flip-back");
  card.classList.toggle("is-flipped", flipped);
  front.setAttribute("aria-expanded", String(flipped));
  // inert: the hidden side cannot be clicked or reached with Tab
  front.inert = flipped;
  back.inert = !flipped;
  if (moveFocus) (flipped ? back.querySelector(".flip-close") : front).focus({ preventScroll: true });
}

function flip(card) {
  if (openCard && openCard !== card) setFlipped(openCard, false, { moveFocus: false }); // only one at a time
  setFlipped(card, true);
  openCard = card;
}

function unflip(card) {
  setFlipped(card, false);
  if (openCard === card) openCard = null;
}

/* ---------- "Book" button ---------- */
async function book() {
  // js/booking.js listens for clicks on [data-tour-id] and selects the tour in the form.
  // Here we only decide where to go next.
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    window.location.href = "/login.html";
    return;
  }
  const section = document.getElementById("book");
  section.scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth" });
  document.getElementById("tour").focus({ preventScroll: true });
}

/* ---------- Drawing ---------- */
function renderTour(tour, today) {
  const item = el("li", "flip-tour");

  const info = el("div", "flip-tour-info");
  info.append(el("h4", null, tour.title));
  const meta = el("p", "flip-tour-meta", formatDates(tour));
  if (tour.days) meta.append(` · ${tour.days} ${tour.days === 1 ? "day" : "days"}`);
  info.append(meta);
  item.append(info);

  const side = el("div", "flip-tour-side");
  side.append(el("strong", "flip-tour-price", priceFormat.format(tour.price)));

  if (tour.start_date && tour.start_date < today) {
    // The booking form only offers tours that have not started yet
    side.append(el("span", "flip-tour-started", "Started"));
  } else {
    const btn = el("button", "btn btn-small", "Book");
    btn.type = "button";
    btn.dataset.tourId = tour.id;
    btn.setAttribute("aria-label", `Book ${tour.title}`);
    btn.addEventListener("click", book);
    side.append(btn);
  }
  item.append(side);
  return item;
}

function renderCard(dest, today) {
  const card = el("article", "flip-card");
  const inner = el("div", "flip-inner");
  const backId = `dest-back-${dest.id}`;
  const label = dest.country ? `${dest.name}, ${dest.country}` : dest.name;

  /* Front: one real button, so click, Enter and Space all work */
  const front = el("button", "flip-front");
  front.type = "button";
  front.setAttribute("aria-expanded", "false");
  front.setAttribute("aria-controls", backId);

  const img = el("span", "flip-img");
  if (dest.image) {
    // The link goes inside url("..."): quotes, backslashes and line breaks are encoded
    // so a link from the database cannot break out of the CSS value
    const safeUrl = dest.image.replace(/["\\\n\r]/g, (c) => encodeURIComponent(c));
    img.style.setProperty("--img", `url("${safeUrl}")`);
  }
  front.append(img);

  const body = el("span", "flip-body");
  const top = el("span", "flip-top");
  top.append(el("span", "flip-name", dest.name));
  if (dest.country) top.append(el("span", "tag", dest.country));
  body.append(top);

  const price = el("span", "flip-price");
  if (dest.minPrice === null) price.textContent = "Tours coming soon";
  else price.append("From ", el("strong", null, priceFormat.format(dest.minPrice)));
  body.append(price);
  if (dest.tours.length) body.append(el("span", "flip-hint", "See tours →"));
  front.append(body);

  /* Back: the destination's tours */
  const back = el("div", "flip-back");
  back.id = backId;
  back.setAttribute("role", "region");
  back.setAttribute("aria-label", `Tours to ${label}`);
  back.inert = true;

  const head = el("div", "flip-back-head");
  head.append(el("h3", null, dest.name));
  const close = el("button", "flip-close", "← Back");
  close.type = "button";
  close.setAttribute("aria-label", `Back to ${dest.name}`);
  close.addEventListener("click", () => unflip(card));
  head.append(close);
  back.append(head);

  if (dest.tours.length === 0) {
    back.append(el("p", "flip-empty", "No tours for this destination yet."));
  } else {
    const list = el("ul", "flip-tours");
    list.append(...dest.tours.map((t) => renderTour(t, today)));
    back.append(list);
  }

  // Clicking empty space on the back also flips the card back
  back.addEventListener("click", (e) => {
    if (!e.target.closest("button, a, li")) unflip(card);
  });

  front.addEventListener("click", () => flip(card));
  card.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && card.classList.contains("is-flipped")) unflip(card);
  });

  inner.append(front, back);
  card.append(inner);
  return card;
}

/* ---------- Load data from Supabase ---------- */
async function loadDestinations() {
  const [destResult, toursResult] = await Promise.all([
    supabase
      .from("destinations")
      .select("*") // "*": works with and without the image_url column (migration 006)
      .order("name", { ascending: true }),
    supabase
      .from("tours")
      .select("id, title, destination_id, price, start_date, days")
      .order("start_date", { ascending: true, nullsFirst: false }), // soonest first, no date last
  ]);

  if (destResult.error || toursResult.error) {
    console.error(destResult.error || toursResult.error);
    showStatus("Could not load destinations. Please try again.");
    return;
  }

  const destinations = destResult.data.map((d) => {
    const tours = toursResult.data.filter((t) => t.destination_id === d.id);
    const prices = tours.map((t) => Number(t.price));
    return {
      id: d.id,
      name: d.name,
      country: d.country,
      image: d.image_url || DEFAULT_IMAGES[d.name] || null,
      tours,
      minPrice: prices.length ? Math.min(...prices) : null,
    };
  });

  if (destinations.length === 0) {
    showStatus("No destinations yet.");
    return;
  }

  const today = todayString();
  grid.replaceChildren(...destinations.map((d) => renderCard(d, today)));
  statusEl.hidden = true;
}

loadDestinations().catch((err) => {
  console.error(err);
  showStatus("Could not load destinations. Please try again.");
});
