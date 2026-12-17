# Destination Cards (Stacked Card Deck)

Branch: `feature/destination-cards`

## Summary

The "Featured destinations" section on the home page becomes a stacked card deck loaded from the Supabase `destinations` table, instead of a grid of six hard-coded cards. Visitors flip through the deck by dragging or with buttons, see a "From €..." price taken from the real tours, and click a card to see that destination's tours. The hero quick search loses its date field.

## Role

Both, plus logged-out visitors. Anyone (logged in or not) can use the deck. Customers and admins see the same cards. Editing destinations from a page belongs to a later admin feature; for now the admin changes them by hand in the Supabase dashboard.

## User stories

- As a visitor or customer, I want to flip through the destinations like a deck of cards, so that browsing feels quick and fun on phone and desktop.
- As a visitor or customer, I want to see each destination's photo, name, country and starting price, so that I can spot a place that fits my budget.
- As a visitor or customer, I want to click a destination card and see only its tours, so that I can choose a concrete trip and book it.
- As an admin, I want a destination added in the database to appear in the deck automatically, so that I do not need a developer to change the page.

## Functional requirements

### Deck

- The six hard-coded cards and the category chips ("All", "Beach", "City & culture", "Adventure") in the "Featured destinations" section (`id="destinations"`) are removed. The heading and intro text stay.
- The deck has one card per row of `destinations`, sorted by name (A–Z).
- Layout: the front card is straight and full size. The next two cards sit behind it, each a little smaller and slightly rotated (one to the right, one to the left), like a fan. Further cards are hidden behind them.
- Each card shows:
  - The destination photo (from the new `image_url` column), filling the card. If it is empty, a placeholder in the Aventra Go colors is shown.
  - Destination name and country (country hidden when empty).
  - A small price: "From €X", where X is the lowest `price` of that destination's tours. With no tours: "Tours coming soon".
- Moving through the deck (the deck loops: after the last card comes the first):
  - Drag the front card left or right with a mouse or a finger. A drag longer than a small distance shows the next card (drag left) or the previous card (drag right). A short drag lets the card spring back.
  - Arrow buttons "←" and "→" under the deck.
  - One dot per destination under the deck; the active one is highlighted. Clicking a dot jumps to that card.
  - Keyboard: when the deck has focus, the Left and Right arrow keys move through it.
  - Dragging sideways on a phone does not block scrolling the page up and down.
- Clicking (or pressing Enter on) the front card:
  - Selects that destination in the Tours section filter, the same as clicking its chip there, including `?destination=<id>` in the page address.
  - Scrolls to the Tours section.
  - A destination with no tours then shows the existing "No tours for this destination yet." message.
  - Finishing a drag never counts as a click.
- Reduced motion: when the device asks for less motion (`prefers-reduced-motion`), cards change instantly without fly or fan animations, and the scroll to Tours jumps instead of sliding.
- Messages: "Loading destinations…" while loading, "No destinations yet." for an empty table, "Could not load destinations. Please try again." when the database cannot be reached. The arrows and dots are hidden in these cases.

### Hero quick search

- The "When?" month field is removed. The quick search keeps "Where to?", "Travelers" and "Plan my trip", and they work as before.

### Images

- The agency's current destination photos are kept. They are saved in `image_url` for the six seeded destinations. No new outside images are added.

### Database change

- A new file `supabase/migrations/006_destination_cards.sql`. Claude writes it but does not run it. The user runs it by hand in the Supabase SQL Editor before the branch is merged.
- It adds one column to `destinations`: `image_url` (text, may be empty).
- It fills `image_url` for the six seeded destinations with the photos the home page uses today.
- Running the file a second time does not cause an error and does not overwrite a photo the admin already changed.

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| destinations | id, name, country, image_url (new) | read (home page); update (migration file, run by hand) |
| tours | destination_id, price | read (home page, for the "From" price) |

New column: `destinations.image_url`. No new tables. The existing table and column names do not change.

## Security rules

- The deck depends on the existing RLS policies in `supabase/migrations/002_security.sql`:
  - "Anyone can read destinations" (`select` for `anon` and `authenticated`).
  - "Anyone can read tours" (`select` for `anon` and `authenticated`).
- The new column is covered by the same policies and the existing GRANTs in `004_grants.sql`. No new policies, triggers or functions are needed.
- Insert, update and delete on `destinations` stay admin-only through the existing "Admins can insert / update / delete destinations" policies and `is_admin()`.
- A visitor or customer must NOT be able to change a destination's name, country or `image_url`, even from the browser console with the anon key.
- Destination names and countries from the database are shown as plain text, never run as HTML.
- The home page reads only `destinations` and `tours`. The frontend uses only the Supabase anon key.

## Pages and UI

- Changed: `index.html`: the "Featured destinations" section (deck, arrows, dots) and the hero quick search (no "When?" field).
- The deck uses the Aventra Go colors, fonts, rounded corners and shadows. The arrows and dots look the same as the reviews slider.
- On phones the deck fits the screen width. On desktop it is centered.
- A logged-out user sees and uses the deck. The home page is not behind login.
- No new pages, so `vite.config.js` does not change.

## Acceptance criteria

- [ ] After running `006_destination_cards.sql`, the deck shows six destinations A–Z with the same photos as before.
- [ ] The front card is straight; the two cards behind it are smaller and rotated like a fan.
- [ ] Each card shows the photo, name, country and "From €X", where X is the lowest tour price of that destination.
- [ ] Dragging the front card left shows the next card, dragging right shows the previous one, and a short drag springs back. This works with a mouse and on a phone.
- [ ] The arrow buttons, the dots and the keyboard Left/Right keys also move through the deck, and the active dot follows the front card.
- [ ] Clicking the Kyoto card scrolls to Tours, selects the Kyoto chip, shows only Kyoto tours and adds `?destination=<id>` to the address. Refreshing keeps the filter.
- [ ] Ending a drag does not open the tours.
- [ ] With "reduce motion" turned on in the system settings, the cards change without animation.
- [ ] A destination added by hand in the Supabase dashboard appears in the deck after a refresh, with "Tours coming soon" and a placeholder photo.
- [ ] The hero quick search has no "When?" field, and "Plan my trip" still fills in the travelers in the booking form.
- [ ] The Tours list and the "Book a trip" form still work.
- [ ] Security: logged out, and logged in as a customer, an update of `destinations.image_url` from the browser console fails, and nothing changes in the database.
- [ ] Works on the live Vercel link, and refreshing the home page with and without `?destination=` does not return a 404.

## Out of scope

- An admin page to add, edit or delete destinations or upload photos.
- Storing photos in Supabase Storage.
- Destination descriptions and categories (the category chips are removed).
- Connecting the hero "Where to?" dropdown to the database.
- GSAP or any other animation library.

## Open questions

None. The user approved the plan: deck without GSAP, category chips removed, current images kept.
