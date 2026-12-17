/* =========================================
   Aventra Go — destination card deck on the home page
   Reads destinations (and the lowest tour price per destination) from
   Supabase and shows them as a stacked, draggable card deck.
   Reading is allowed for everyone by the RLS policies
   "Anyone can read destinations" and "Anyone can read tours".
   ========================================= */

import { supabase } from "./supabaseClient.js";

const deck = document.getElementById("dest-deck");
const statusEl = document.getElementById("dest-status");
const liveEl = document.getElementById("dest-live");
const controls = document.getElementById("dest-controls");
const dotsWrap = document.getElementById("dest-dots");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const DRAG_THRESHOLD = 80; // px: a longer drag changes the card
const CLICK_SLOP = 6;      // px: a shorter move still counts as a click
const VISIBLE_BEHIND = 2;  // how many cards show behind the front card

// Position of the cards behind the front one: [x shift px, rotation deg, scale]
const FAN = [
  [0, 0, 1],
  [26, 5, 0.93],
  [-26, -5, 0.86],
];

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

let destinations = []; // [{ id, name, country, image, minPrice }]
let cards = [];
let dots = [];
let current = 0;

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

// Index of a card counted from the front: 0 = front, 1 = next, ...
function offsetOf(index) {
  return (index - current + destinations.length) % destinations.length;
}

/* ---------- Drawing ---------- */
function showStatus(message) {
  statusEl.textContent = message;
  statusEl.hidden = false;
  controls.hidden = true;
  deck.hidden = true;
}

function renderCard(dest) {
  const card = el("article", "deck-card");

  const img = el("div", "deck-img");
  if (dest.image) {
    // The link goes inside url("..."): quotes, backslashes and line breaks are encoded
    // so a link from the database cannot break out of the CSS value
    const safeUrl = dest.image.replace(/["\\\n\r]/g, (c) => encodeURIComponent(c));
    img.style.setProperty("--img", `url("${safeUrl}")`);
  }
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

function renderDots() {
  dots = destinations.map((dest, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.setAttribute("aria-label", `Show ${dest.name}`);
    dot.addEventListener("click", () => goTo(i));
    return dot;
  });
  dotsWrap.replaceChildren(...dots);
}

// Puts every card in its fan position. dragX moves only the front card.
function layout(dragX = 0) {
  cards.forEach((card, i) => {
    const offset = offsetOf(i);
    card.classList.toggle("is-front", offset === 0);
    card.setAttribute("aria-hidden", String(offset !== 0));

    if (offset === 0) {
      card.style.transform = `translateX(${dragX}px) rotate(${dragX / 18}deg)`;
      card.style.zIndex = destinations.length + 1;
      card.style.opacity = "1";
    } else if (offset <= VISIBLE_BEHIND) {
      const [x, rot, scale] = FAN[offset];
      card.style.transform = `translateX(${x}px) rotate(${rot}deg) scale(${scale})`;
      card.style.zIndex = destinations.length - offset;
      card.style.opacity = "1";
    } else {
      card.style.transform = `scale(0.8)`;
      card.style.zIndex = 0;
      card.style.opacity = "0";
    }
  });

  dots.forEach((dot, i) => {
    dot.classList.toggle("is-active", i === current);
    dot.setAttribute("aria-current", i === current ? "true" : "false");
  });
}

function goTo(index, { announce = true } = {}) {
  current = (index + destinations.length) % destinations.length;
  layout();
  if (announce) {
    const dest = destinations[current];
    liveEl.textContent = `${dest.name}, ${current + 1} of ${destinations.length}`;
  }
}

/* ---------- Open the tours of the front card ---------- */
function openTours() {
  const dest = destinations[current];
  if (!dest) return;
  // js/tours.js listens for this event and selects the destination
  // (it also writes ?destination=<id> into the address)
  window.dispatchEvent(new CustomEvent("aventra:select-destination", { detail: { id: dest.id } }));
  document.getElementById("tours").scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth" });
}

/* ---------- Dragging (mouse and touch, through Pointer Events) ---------- */
let startX = 0;
let dragX = 0;
let dragging = false;
let pointerId = null;

deck.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || !e.target.closest(".deck-card.is-front")) return;
  dragging = true;
  pointerId = e.pointerId;
  startX = e.clientX;
  dragX = 0;
  deck.setPointerCapture(pointerId);
  deck.classList.add("is-dragging");
});

deck.addEventListener("pointermove", (e) => {
  if (!dragging || e.pointerId !== pointerId) return;
  dragX = e.clientX - startX;
  layout(dragX);
});

function endDrag(e, cancelled = false) {
  if (!dragging || e.pointerId !== pointerId) return;
  dragging = false;
  deck.classList.remove("is-dragging");
  if (deck.hasPointerCapture(pointerId)) deck.releasePointerCapture(pointerId);

  if (!cancelled && Math.abs(dragX) < CLICK_SLOP) {
    layout();
    openTours(); // a tap, not a drag
  } else if (!cancelled && dragX <= -DRAG_THRESHOLD) {
    goTo(current + 1); // dragged left -> next
  } else if (!cancelled && dragX >= DRAG_THRESHOLD) {
    goTo(current - 1); // dragged right -> previous
  } else {
    layout(); // short drag: spring back
  }
  dragX = 0;
}

deck.addEventListener("pointerup", (e) => endDrag(e));
deck.addEventListener("pointercancel", (e) => endDrag(e, true));

/* ---------- Buttons and keyboard ---------- */
document.getElementById("dest-prev").addEventListener("click", () => goTo(current - 1));
document.getElementById("dest-next").addEventListener("click", () => goTo(current + 1));

deck.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") { e.preventDefault(); goTo(current - 1); }
  else if (e.key === "ArrowRight") { e.preventDefault(); goTo(current + 1); }
  else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTours(); }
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

  destinations = destResult.data.map((d) => ({
    id: d.id,
    name: d.name,
    country: d.country,
    image: d.image_url || DEFAULT_IMAGES[d.name] || null,
    minPrice: minPrice.get(d.id) ?? null,
  }));

  if (destinations.length === 0) {
    showStatus("No destinations yet.");
    return;
  }

  cards = destinations.map(renderCard);
  deck.replaceChildren(...cards);
  renderDots();
  goTo(0, { announce: false });

  statusEl.hidden = true;
  deck.hidden = false;
  controls.hidden = destinations.length < 2;
}

loadDestinations().catch((err) => {
  console.error(err);
  showStatus("Could not load destinations. Please try again.");
});
