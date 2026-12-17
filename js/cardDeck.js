/* =========================================
   Aventra Go — stacked card deck (shared)
   One card at the front, two fanned out behind it. Change the card by
   dragging (mouse or touch), the ← → buttons, the dots or the arrow keys.
   A tap, Enter or Space on the front card calls onActivate.
   Used by js/destinations.js and js/tours.js.
   ========================================= */

const DRAG_THRESHOLD = 80; // px: a longer drag changes the card
const CLICK_SLOP = 6;      // px: a shorter move still counts as a click
const VISIBLE_BEHIND = 2;  // how many cards show behind the front card

// Position of the cards behind the front one: [x shift px, rotation deg, scale]
const FAN = [
  [0, 0, 1],
  [26, 5, 0.93],
  [-26, -5, 0.86],
];

/**
 * @param {object} options
 * @param {HTMLElement} options.deck      the element that holds the cards
 * @param {HTMLElement} options.controls  wrapper of the ← dots → controls
 * @param {HTMLElement} options.prev      "previous" button
 * @param {HTMLElement} options.next      "next" button
 * @param {HTMLElement} options.dotsWrap  where the dots go
 * @param {HTMLElement} options.liveEl    hidden text read by screen readers
 * @param {(item) => string} options.label        short name of an item ("Santorini")
 * @param {(item, card) => void} options.onActivate  tap / Enter on the front card
 */
export function createCardDeck({ deck, controls, prev, next, dotsWrap, liveEl, label, onActivate }) {
  let items = [];
  let cards = [];
  let dots = [];
  let current = 0;

  // Index of a card counted from the front: 0 = front, 1 = next, ...
  const offsetOf = (index) => (index - current + items.length) % items.length;

  // Puts every card in its fan position. dragX moves only the front card.
  function layout(dragX = 0) {
    cards.forEach((card, i) => {
      const offset = offsetOf(i);
      card.classList.toggle("is-front", offset === 0);
      card.setAttribute("aria-hidden", String(offset !== 0));
      card.inert = offset !== 0; // links on the cards behind cannot be reached with Tab

      if (offset === 0) {
        card.style.transform = `translateX(${dragX}px) rotate(${dragX / 18}deg)`;
        card.style.zIndex = items.length + 1;
        card.style.opacity = "1";
      } else if (offset <= VISIBLE_BEHIND) {
        const [x, rot, scale] = FAN[offset];
        card.style.transform = `translateX(${x}px) rotate(${rot}deg) scale(${scale})`;
        card.style.zIndex = items.length - offset;
        card.style.opacity = "1";
      } else {
        card.style.transform = "scale(0.8)";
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
    if (items.length === 0) return;
    current = (index + items.length) % items.length;
    layout();
    if (announce) liveEl.textContent = `${label(items[current])}, ${current + 1} of ${items.length}`;
  }

  function activate() {
    if (items[current]) onActivate(items[current], cards[current]);
  }

  /* ---------- Dragging (mouse and touch, through Pointer Events) ---------- */
  let startX = 0;
  let dragX = 0;
  let dragging = false;
  let pointerId = null;

  deck.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !e.target.closest(".deck-card.is-front")) return;
    if (e.target.closest("a, button")) return; // links and buttons on the card work as usual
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
      activate(); // a tap, not a drag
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
  prev.addEventListener("click", () => goTo(current - 1));
  next.addEventListener("click", () => goTo(current + 1));

  deck.addEventListener("keydown", (e) => {
    if (e.target !== deck) return; // keys on a link inside a card work as usual
    if (e.key === "ArrowLeft") { e.preventDefault(); goTo(current - 1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); goTo(current + 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(); }
  });

  /* ---------- New list of items (first load, or after a filter) ---------- */
  function setItems(newItems, renderCard) {
    items = newItems;
    cards = items.map((item) => {
      const card = renderCard(item);
      card.classList.add("deck-card");
      return card;
    });
    deck.replaceChildren(...cards);

    dots = items.map((item, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", `Show ${label(item)}`);
      dot.addEventListener("click", () => goTo(i));
      return dot;
    });
    dotsWrap.replaceChildren(...dots);

    current = 0;
    layout();
    deck.hidden = items.length === 0;
    controls.hidden = items.length < 2;
  }

  return { setItems, goTo };
}
