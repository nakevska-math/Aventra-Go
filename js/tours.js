/* =========================================
   Aventra Go — tours list on the home page
   Reads tours and destinations from Supabase and shows them as a stacked
   card deck (js/cardDeck.js), one tour at a time, with a destination filter. Reading is allowed for everyone by the
   RLS policies "Anyone can read tours" and "Anyone can read destinations".
   ========================================= */

import { supabase } from "./supabaseClient.js";
import { createCardDeck } from "./cardDeck.js";
import { destinationImage, setImage } from "./destinationImages.js";

const filterBar = document.getElementById("tour-filter");
const countEl = document.getElementById("tour-count");
const statusEl = document.getElementById("tour-status");

let tours = [];
let destinations = [];
let selected = "all"; // "all" or a destination id

/* ---------- Formatting helpers ---------- */
const priceFormat = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

// "2027-06-12" -> "12 Jun 2027" (read as a local date, so the day does not shift)
function formatDate(value) {
  if (!value) return "Flexible dates";
  return dateFormat.format(new Date(`${value}T00:00:00`));
}

// "Santorini, Greece", "Santorini" or "Other" when the tour has no destination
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

/* ---------- Filter in the address (URL) ---------- */
function readFilterFromUrl() {
  const id = new URLSearchParams(window.location.search).get("destination");
  // Unknown destination -> back to "All" without an error
  return destinations.some((d) => d.id === id) ? id : "all";
}

function writeFilterToUrl() {
  const url = new URL(window.location.href);
  if (selected === "all") url.searchParams.delete("destination");
  else url.searchParams.set("destination", selected);
  history.replaceState(null, "", url);
}

/* ---------- Drawing ---------- */
function showStatus(message, withButton = false) {
  statusEl.replaceChildren(el("p", null, message));
  if (withButton) {
    const btn = el("button", "btn btn-small", "Show all tours");
    btn.type = "button";
    btn.addEventListener("click", () => selectDestination("all"));
    statusEl.append(btn);
  }
  statusEl.hidden = false;
}

function renderChips() {
  const chips = [{ id: "all", name: "All" }, ...destinations].map((dest) => {
    const chip = el("button", "chip", dest.name);
    chip.type = "button";
    chip.dataset.destination = dest.id;
    chip.classList.toggle("is-active", dest.id === selected);
    chip.setAttribute("aria-pressed", String(dest.id === selected));
    chip.addEventListener("click", () => selectDestination(dest.id));
    return chip;
  });
  filterBar.replaceChildren(...chips);
}

// One tour card: the destination photo on top, the details below
function renderCard(tour) {
  const card = el("article", "tour-deck-card");

  const img = el("div", "tour-deck-img");
  setImage(img, destinationImage(tour.destination));
  img.append(el("span", "tag", destinationLabel(tour.destination)));
  card.append(img);

  const body = el("div", "tour-deck-body");
  card.append(body);
  body.append(el("h3", null, tour.title));
  body.append(el("p", "tour-desc", tour.description));

  const meta = el("div", "tour-meta");
  meta.append(el("span", null, `📅 ${formatDate(tour.start_date)}`));
  if (tour.days) meta.append(el("span", null, `🕒 ${tour.days} ${tour.days === 1 ? "day" : "days"}`));
  body.append(meta);

  const foot = el("div", "dest-foot");
  const price = el("span", "price");
  price.append(el("strong", null, priceFormat.format(tour.price)), " per person");
  const book = el("a", "link-btn", "Book →");
  book.href = "#book";
  // js/booking.js selects this tour in the booking form
  book.dataset.tourId = tour.id;
  foot.append(price, book);
  body.append(foot);

  return card;
}

function renderTours() {
  const shown = selected === "all"
    ? tours
    : tours.filter((t) => t.destination_id === selected); // tours with no destination only show under "All"

  cardDeck.setItems(shown, renderCard);
  countEl.textContent = `${shown.length} ${shown.length === 1 ? "tour" : "tours"}`;

  if (shown.length === 0) {
    showStatus(selected === "all" ? "No tours yet." : "No tours for this destination yet.", selected !== "all");
  } else {
    statusEl.hidden = true;
  }
}

function selectDestination(id) {
  selected = id;
  writeFilterToUrl();
  renderChips();
  renderTours();
}

// js/destinations.js sends this event when a destination card is clicked
window.addEventListener("aventra:select-destination", (e) => {
  const id = e.detail?.id;
  if (destinations.some((d) => d.id === id)) {
    selectDestination(id);
  } else if (destinations.length === 0) {
    // Tours are still loading: put the choice in the address, loadTours() reads it from there
    const url = new URL(window.location.href);
    url.searchParams.set("destination", id);
    history.replaceState(null, "", url);
  }
});

/* ---------- Card deck ---------- */
const cardDeck = createCardDeck({
  deck: document.getElementById("tour-deck"),
  controls: document.getElementById("tour-controls"),
  prev: document.getElementById("tour-prev"),
  next: document.getElementById("tour-next"),
  dotsWrap: document.getElementById("tour-dots"),
  liveEl: document.getElementById("tour-live"),
  label: (tour) => tour.title,
  // A tap or Enter on the front card does the same as its "Book →" link:
  // js/booking.js selects the tour in the booking form and the page scrolls to it
  onActivate: (tour, card) => card.querySelector("[data-tour-id]").click(),
});

/* ---------- Load data from Supabase ---------- */
async function loadTours() {
  const [toursResult, destResult] = await Promise.all([
    supabase
      .from("tours")
      .select("id, title, description, destination_id, price, start_date, days, destination:destinations(*)") // "*": also image_url, if migration 006 has been run
      .order("start_date", { ascending: true, nullsFirst: false }), // soonest first, no date last
    supabase
      .from("destinations")
      .select("id, name, country")
      .order("name", { ascending: true }),
  ]);

  if (toursResult.error || destResult.error) {
    console.error(toursResult.error || destResult.error);
    countEl.textContent = "";
    showStatus("Could not load tours. Please try again.");
    return;
  }

  tours = toursResult.data;
  destinations = destResult.data;
  selected = readFilterFromUrl();
  writeFilterToUrl(); // removes an unknown ?destination= from the address
  renderChips();
  renderTours();
}

loadTours().catch((err) => {
  console.error(err);
  showStatus("Could not load tours. Please try again.");
});
