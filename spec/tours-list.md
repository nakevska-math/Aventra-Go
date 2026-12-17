# Tours List with Destination Filter

Branch: `feature/tours-list-01`

## Summary

The Tours section on the home page shows the real tours from the Supabase `tours` table instead of the hard-coded "Choose your travel style" cards. Each tour shows its destination, price, start date and length. Visitors can filter the list by destination. A seed file fills the database with example destinations and tours that match the home page.

## Role

Both, plus logged-out visitors. Anyone (logged in or not) can view and filter tours. Customers and admins see the same list. Managing tours belongs to a later admin feature.

## User stories

- As a visitor or customer, I want to see all tours on the home page, so that I can compare trips.
- As a visitor or customer, I want to filter tours by destination, so that I only see trips to the place I am interested in.
- As a visitor or customer, I want to see the price, start date and number of days of each tour, so that I can decide if it fits my budget and plans.
- As a visitor, I want the chosen destination to stay after a refresh, so that I do not have to choose it again.

## Functional requirements

- The Tours section of `index.html` (`id="tours"`) no longer has the three hard-coded cards ("Guided group tours", "Tailor-made trips", "Weekend getaways"). It is filled with every row of the `tours` table instead.
- Each tour card shows:
  - Title
  - Destination as "Name, Country" (from `destinations`, through `tours.destination_id`). A tour with no destination shows the label "Other".
  - Description (long text is shortened on the card)
  - Price per person in euros (e.g. "€1,190 per person")
  - Start date in a readable format (e.g. "12 Jun 2027"). If `start_date` is empty: "Flexible dates".
  - Length (e.g. "7 days"). Hidden when `days` is empty.
  - A "Book" button
- All tours are shown, including tours whose start date is in the past. Tours are sorted by start date, soonest first. Tours with no start date come last.
- Above the tour cards there is a destination filter in the same chip style as the "Featured destinations" filter:
  - First chip "All" (the default, selected when the page opens).
  - One chip per row in `destinations`, showing the destination name, sorted by name.
  - Clicking a destination chip shows only tours with that `destination_id`. Clicking "All" shows every tour again.
  - Tours without a destination ("Other") appear only when "All" is selected. There is no "Other" chip.
  - The chosen destination is kept in the page address (e.g. `/?destination=<id>`), so refreshing the page keeps the filter. An unknown destination in the address falls back to "All" without an error.
- A counter above the cards shows how many tours are shown (e.g. "8 tours").
- While data is loading, the section shows "Loading tours…".
- When no tours match the chosen destination, the section shows "No tours for this destination yet." with a button that selects "All".
- When the database cannot be reached, the section shows "Could not load tours. Please try again." instead of an empty list.
- The "Book" button works like the "Book →" links on the destination cards: it scrolls to the existing "Book a trip" section and fills in the tour's destination. Saving bookings to the database is a later feature.
- The existing "Featured destinations" cards, chips and hero "Quick search" form keep working as they do now.

### Seed data

- A new file `supabase/migrations/003_seed_tours.sql` adds example data. Claude writes it but does not run it. The user runs it by hand in the Supabase SQL Editor.
- At least 5 destinations, matching the destination cards on the home page: Santorini (Greece), Kyoto (Japan), Bali (Indonesia), Swiss Alps (Switzerland), Marrakech (Morocco) and Patagonia (Argentina).
- At least 8 tours linked to those destinations. Prices and number of days match the home page cards (e.g. Santorini from €1,190 for 7 nights, Kyoto from €2,450 for 9 nights).
- At least one tour has no destination, to test the "Other" label.
- Every `start_date` is in 2027.
- Running the file a second time does not create duplicate destinations or tours.

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| tours | id, title, description, destination_id, price, start_date, days | read (home page); create (seed file, run by hand) |
| destinations | id, name, country | read (home page); create (seed file, run by hand) |

No new tables or columns. The existing table and column names do not change.

## Security rules

- The page depends on the existing RLS policies in `supabase/migrations/002_security.sql`:
  - "Anyone can read tours" (`select` for `anon` and `authenticated`).
  - "Anyone can read destinations" (`select` for `anon` and `authenticated`).
- Insert, update and delete on `tours` and `destinations` stay admin-only through the existing "Admins can insert / update / delete" policies and the `is_admin()` function.
- A visitor or customer must NOT be able to create, change or delete a tour or destination, even from the browser console with the anon key.
- The seed file is run only by the project owner in the Supabase SQL Editor. It is never run from the website.
- The home page reads only `tours` and `destinations`. It never reads `bookings` or other users' `profiles`.
- The frontend uses only the Supabase anon key. No new triggers, database functions or policies are needed.
- `supabase/migrations/004_grants.sql` gives the `anon` and `authenticated` roles the basic table permissions (GRANT). Without them Supabase answers "permission denied for table" before RLS is checked. The GRANTs only allow the operation types; RLS policies and triggers still decide which rows and changes are allowed.

## Pages and UI

- Changed: `index.html`, Tours section (`id="tours"`). The heading stays in the same style. The hard-coded cards are replaced by the destination chips, the counter and the tour cards from the database.
- The tour cards use the existing `tour-card` and `tour-grid` look: same colors, fonts, rounded cards, hover effect, and three columns on desktop, one on phones.
- Messages: loading, empty result and load error, as described above.
- A logged-out user sees the full list and can filter it. The home page is not behind login.
- No new pages, so `vite.config.js` does not change.

## Acceptance criteria

- [ ] After running `003_seed_tours.sql` in the Supabase SQL Editor, the Tours section on the home page shows all seeded tours, sorted by start date.
- [ ] Each card shows the title, "Name, Country", price per person, a 2027 start date and the number of days.
- [ ] The tour with no destination shows "Other".
- [ ] The chips show "All" plus every destination from the `destinations` table.
- [ ] Clicking a destination chip shows only its tours and updates the counter. The "Other" tour is hidden. Clicking "All" shows every tour again, including "Other".
- [ ] A destination with no tours shows "No tours for this destination yet."
- [ ] Refreshing the page after choosing a destination keeps the same filter.
- [ ] A tour added by hand in the Supabase dashboard appears after a refresh.
- [ ] Running the seed file a second time does not create duplicates.
- [ ] The "Featured destinations" filter, the hero search and the "Book a trip" form still work. Clicking "Book" on a tour scrolls to the form with the destination filled in.
- [ ] The section looks right on a phone-width screen and on desktop, in the Aventra Go design.
- [ ] Security: logged out, an insert, update or delete on `tours` or `destinations` from the browser console with the anon key fails with an RLS error, and nothing changes in the database.
- [ ] Security: logged in as a customer, the same insert, update or delete from the browser console also fails.
- [ ] Works on the live Vercel link, and refreshing the home page with and without `?destination=` does not return a 404.

## Out of scope

- Saving bookings to the database (later branch, e.g. `feature/booking-form`).
- A separate tour detail page.
- Admin pages to add, edit or delete tours and destinations.
- Other filters (price, dates, days), text search and sorting options.
- Tour images (the `tours` table has no image column).
- Connecting the hero "Quick search" form and the "Featured destinations" cards to the database.

## Open questions

None. All questions were answered by the user.
