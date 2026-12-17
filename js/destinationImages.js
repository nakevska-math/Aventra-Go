/* =========================================
   Aventra Go — destination photos (shared)
   Used by the destination cards (js/destinations.js) and the tour cards (js/tours.js).
   ========================================= */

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

// Photo link of a destination row, or null when there is none
export function destinationImage(dest) {
  if (!dest) return null;
  return dest.image_url || DEFAULT_IMAGES[dest.name] || null;
}

// Puts a photo link on an element as the CSS variable --img (used in the CSS as background).
// Quotes, backslashes and line breaks are encoded so a link from the database
// cannot break out of the CSS url("...") value.
export function setImage(element, url) {
  if (!url) return;
  const safeUrl = url.replace(/["\\\n\r]/g, (c) => encodeURIComponent(c));
  element.style.setProperty("--img", `url("${safeUrl}")`);
}
