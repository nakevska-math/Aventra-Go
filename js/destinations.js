/* =========================================
   Aventra Go — destination card deck on the home page
   Reads destinations (and the lowest tour price per destination) from
   Supabase and shows them as a stacked, draggable card deck (js/cardDeck.js).
   Reading is allowed for everyone by the RLS policies
   "Anyone can read destinations" and "Anyone can read tours".
   ========================================= */

import { supabase } from "./supabaseClient.js";
import { createCardDeck } from "./cardDeck.js";
import { destinationImage, setImage } from "./destinationImages.js";

const deck = document.getElementById("dest-deck");
const statusEl = document.getElementById("dest-status");
const controls = document.getElementById("dest-controls");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const priceFormat = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

// Small helper: create an element with a class and text
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text; // text from the database is never run as HTML
  return node;
}

/* ---------- Drawing ---------- */
function showStatus(message) {
  statusEl.textContent = message;
  statusEl.hidden = false;
  controls.hidden = true;
  deck.hidden = true;
}

function renderCard(dest) {
  const card = el("article");

  const img = el("div", "deck-img");
  setImage(img, dest.image);
  card.append(img);

  const body = el("div", "deck-body");
  const top = el("div", "deck-top");
  top.append(el("h3", null, dest.name));
  if (dest.country) top.append(el("span", "tag", dest.country));
  body.append(top);

  const price = el("p", "deck-price");
  if (dest.minPrice === null) {
    price.textContent = "Tours coming soon";
  } else {
    price.append("From ", el("strong", null, priceFormat.format(dest.minPrice)));
  }
  body.append(price);
  card.append(body);

  return card;
}

/* ---------- Open the tours of the front card ---------- */
function openTours(dest) {
  // js/tours.js listens for this event and selects the destination
  // (it also writes ?destination=<id> into the address)
  window.dispatchEvent(new CustomEvent("aventra:select-destination", { detail: { id: dest.id } }));
  document.getElementById("tours").scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth" });
}

const cardDeck = createCardDeck({
  deck,
  controls,
  prev: document.getElementById("dest-prev"),
  next: document.getElementById("dest-next"),
  dotsWrap: document.getElementById("dest-dots"),
  liveEl: document.getElementById("dest-live"),
  label: (dest) => dest.name,
  onActivate: openTours,
});

/* ---------- Load data from Supabase ---------- */
async function loadDestinations() {
  const [destResult, toursResult] = await Promise.all([
    supabase
      .from("destinations")
      .select("*") // "*": works with and without the image_url column (migration 006)
      .order("name", { ascending: true }),
    supabase.from("tours").select("destination_id, price"),
  ]);

  if (destResult.error || toursResult.error) {
    console.error(destResult.error || toursResult.error);
    showStatus("Could not load destinations. Please try again.");
    return;
  }

  // Lowest tour price per destination
  const minPrice = new Map();
  for (const tour of toursResult.data) {
    if (!tour.destination_id) continue;
    const price = Number(tour.price);
    const old = minPrice.get(tour.destination_id);
    if (old === undefined || price < old) minPrice.set(tour.destination_id, price);
  }

  const destinations = destResult.data.map((d) => ({
    id: d.id,
    name: d.name,
    country: d.country,
    image: destinationImage(d),
    minPrice: minPrice.get(d.id) ?? null,
  }));

  if (destinations.length === 0) {
    showStatus("No destinations yet.");
    return;
  }

  cardDeck.setItems(destinations, renderCard);
  statusEl.hidden = true;
}

loadDestinations().catch((err) => {
  console.error(err);
  showStatus("Could not load destinations. Please try again.");
});
