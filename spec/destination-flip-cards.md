# Destination Flip Cards

Branch: `feature/destination-flip-cards`

## Summary

The stacked destination card deck becomes a grid of flip cards. The front of a card shows the destination. The back lists that destination's tours, each with a "Book" button. The separate Tours section and the "Featured destinations" title are removed, so the home page shows each destination and its offers in one place.

## Role

Both, plus logged-out visitors. Everyone sees the same cards. Booking needs a logged-in user.

## User stories

- As a visitor, I want to see all destinations at once in a tidy grid, so that I can compare them quickly.
- As a visitor, I want to flip a destination card to see its tours, dates and prices, so that I do not need to scroll to another section.
- As a customer, I want a "Book" button next to each tour that opens the booking form with that tour already chosen, so that booking takes fewer steps.
- As a keyboard or screen reader user, I want the cards to work with Tab, Enter, Space and Escape, so that I can use them without a mouse.

## Functional requirements

### Grid
- One card per row of `destinations`, sorted by name (A–Z).
- 3 cards per row on desktop, 2 on tablet (≤ 1000px) and 1 on mobile (≤ 600px). All cards are the same size (4:5).

### Front
- The photo comes from `destinations.image_url`. If that is empty, the built-in photo for that name is used. If there is no photo at all, a teal-to-navy gradient is shown.
- Name and country (the country is hidden when it is empty).
- "From €X", where X is the lowest `price` of the destination's tours. A destination with no tours shows "Tours coming soon".

### Flip
- The whole front is one `<button>` with `aria-expanded` and `aria-controls` (pointing to the back). A click, Enter or Space flips the card with a smooth 3D turn.
- Flipping a card turns any other flipped card back, so only one card is flipped at a time.
- The back has a "← Back" button. Clicking empty space on the back or pressing Escape also turns the card back.
- Focus moves to "Back" after a flip, and to the front again after flipping back. The hidden side is `inert`, so Tab cannot reach it.
- With `prefers-reduced-motion: reduce` there is no 3D turn: the back simply appears over the front.

### Back
- One row per tour of that destination, soonest first (tours with no date come last): title, dates, days and the price per person.
- Dates: "12 Jun – 18 Jun 2027". The end date is `start_date + days − 1`, because `tours` has no end date column. A tour with no date shows "Flexible dates".
- "Book" button. If the user is logged in, the page scrolls to the booking form and that tour is already selected (js/booking.js listens for buttons with `data-tour-id`). If the user is logged out, they are sent to `login.html`.
- A tour that has already started shows "Started" instead of "Book". This matches the booking form, which offers only tours that have not started yet.
- A destination with no tours shows "No tours for this destination yet."

### Removed
- The "Featured destinations" heading and intro, the deck (drag, arrows, dots), the Tours section with its destination filter, `js/tours.js`, the "Tours" links in the hamburger menu and the footer, and the CSS that is no longer used.

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| destinations | id, name, country, image_url | read |
| tours | id, title, destination_id, price, start_date, days | read |
| bookings | (through the existing booking form) | create |

No new columns or tables.

## Security rules

- Reading uses the existing RLS policies "Anyone can read destinations" and "Anyone can read tours".
- Bookings are still protected by RLS ("Customers can create own bookings") and by the trigger that sets the status and calculates `total_price`. The "Book" button only fills in the form: it saves nothing.
- Text from the database is added with `textContent`, never as HTML. The image link is encoded before it goes into the CSS `url()`.

## Pages and UI

- index.html: the `#destinations` section holds the grid. The Tours section is removed.

## Acceptance criteria

- [ ] 3 / 2 / 1 cards per row on desktop, tablet and mobile, all the same size.
- [ ] Click, Enter and Space flip a card. "Back", a click on empty space and Escape flip it back.
- [ ] Opening a second card turns the first one back.
- [ ] `aria-expanded` changes between false and true.
- [ ] With reduced motion turned on in the operating system, there is no 3D turn.
- [ ] Logged in: "Book" scrolls to the form with the tour already selected, and the booking can be sent.
- [ ] Logged out: "Book" opens login.html.
- [ ] There is no "Tours" link and no Tours section anywhere on the page.

## Out of scope

- Returning to the chosen tour after logging in (login always goes back to the home page).
- Editing destinations or tours from a page.
