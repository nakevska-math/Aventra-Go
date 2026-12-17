# Booking Form and My Bookings

Branch: `feature/booking-form`

## Summary

The "Book a trip" section on the home page becomes a real booking form. A logged-in customer chooses a tour from the database, enters the number of travelers, a phone number and an optional note, and the booking is saved in the Supabase `bookings` table with status Pending. Today the form only checks the fields in the browser and saves nothing. A new "My bookings" page lets the customer see their own bookings, and change or delete them while they are still Pending.

## Role

Customer (any logged-in user). A logged-out visitor sees the booking form but is asked to log in before booking, and is sent to the login page when opening My bookings. An admin who opens My bookings sees only their own bookings, like a customer. Reviewing and confirming all bookings belongs to a later admin feature.

## User stories

- As a customer, I want to choose a tour and book it for a number of travelers, so that Aventra Go can plan my trip.
- As a customer, I want to see the price per person and the total price before I send the booking, so that I know how much the trip costs.
- As a customer, I want to see a clear message after I book, with a link to My bookings, so that I know the booking was saved and where to find it.
- As a customer, I want the "Book" button on a tour card to open the form with that tour already chosen, so that I do not have to look for it again.
- As a visitor, I want to be told that I must log in to book, so that I understand why I cannot send the form.
- As a customer, I want to see all my bookings with their status and the admin's comment, so that I know which trips are confirmed.
- As a customer, I want to change the number of travelers, the phone or the note of a Pending booking, so that I can fix mistakes before the admin reviews it.
- As a customer, I want to delete a Pending booking, after confirming, so that I can cancel a trip I no longer want.

## Functional requirements

### Booking form (home page)

- The "Book a trip" section of `index.html` (`id="book"`) keeps its place, heading, left-side info text and contact list. The form fields change to match the `bookings` table:
  - Tour * – a dropdown filled from the `tours` table. Each option shows the tour title, destination ("Name, Country", or "Other" when the tour has no destination) and start date ("Flexible dates" when empty). Sorted by start date, soonest first, tours with no start date last. First option: "Select a tour".
    - Tours whose start date is before today are not shown in the dropdown. Tours with no start date are shown. This is done only in the browser; there is no new trigger. The tours list section still shows every tour.
  - Travelers * – a whole number from 1 to 20. Default 1.
  - Phone * – required. At least 6 characters, only digits, spaces, "+", "-" and brackets. The field always starts empty; it is not filled in from earlier bookings.
  - Note – optional, at most 500 characters (e.g. special requests).
  - The existing checkbox "I agree to be contacted by Aventra Go about this booking." stays required. It is checked only in the browser and is not saved.
- The old fields that do not exist in the `bookings` table are removed from the form: full name, email, destination, departure date, return date, adults, children, budget and travel style. The customer's name and email come from their account.
- Under the fields the form shows a price summary that updates when the tour or travelers change: "€1,190 per person × 2 travelers = €2,380". When no tour is chosen the summary is hidden.
- The "Book" button on a tour card (from the tours list feature) scrolls to the form and selects that tour in the Tour dropdown. For a tour whose start date is already in the past, it scrolls to the form with no tour selected and shows "This tour has already started. Please choose another tour."
- The "Book →" links on the "Featured destinations" cards scroll to the form without choosing a tour.
- The hero "Quick search" form still scrolls to the booking form and fills in Travelers from its own Travelers field. Its destination and month are not used by the booking form.
- Validation in the browser, before sending: a tour is chosen, travelers is a whole number from 1 to 20, phone is filled in and has a valid format, note is not longer than 500 characters, the agreement box is checked. Each error is shown under its field in the existing error style, and nothing is sent.
- On submit, a new row is created in `bookings` with `user_id` (the logged-in user), `tour_id`, `travelers`, `phone` and `note`. The form never sends `status`, `admin_comment` or `total_price`: the database sets status to Pending and calculates the total price.
- While saving, the submit button is disabled and shows "Sending…", so the booking cannot be sent twice.
- After a successful save, the form is cleared (the phone field is empty again) and a success message shows: "Thank you! Your booking for <tour title> is saved with status Pending. Total: €<total_price>." The total shown is the one returned by the database. Under the message there is a "See my bookings" link to `/my-bookings.html` and a "Make another booking" button that shows the empty form again.
- When the save fails (no connection, or the database refuses it), the form keeps the entered values and shows "Could not save your booking. Please try again."
- While tours are loading, the Tour dropdown shows "Loading tours…". When tours cannot be loaded, the form shows "Could not load tours. Please try again." and the submit button is disabled.
- Logged-out visitor: the form is shown but the fields and submit button are disabled, with the message "Please log in to book a trip" and links to Log in and Sign up. After logging in, the user returns to the home page and can book.
- If the session ends while the form is open (e.g. logged out in another tab), submitting shows the "Please log in to book a trip" message instead of an error.

### My bookings page

- New page `my-bookings.html`, added to `vite.config.js`.
- Logged-out user: the page sends them to `/login.html` right away, before any booking data is loaded. After logging in they go to the home page, as today.
- The page lists only the logged-in user's own bookings (`user_id` is their id), newest first (by `created_at`).
- Each booking shows:
  - Tour title
  - Destination as "Name, Country" ("Other" when the tour has no destination)
  - Tour start date ("Flexible dates" when empty)
  - Number of travelers
  - Total price in euros (e.g. "€2,380")
  - Status as a colored label: Pending, Confirmed or Cancelled
  - Admin comment, under the heading "Comment from Aventra Go". Hidden when empty.
  - Date the booking was made (e.g. "Booked on 17 Dec 2026")
- Edit and Delete buttons are shown only on bookings with status Pending. Confirmed and Cancelled bookings have no buttons.
- Edit:
  - Opens a small form inside the booking card with Travelers, Phone and Note, filled with the current values. The tour cannot be changed.
  - Same validation as the booking form (travelers 1–20, phone required with a valid format, note at most 500 characters).
  - "Save" sends only `travelers`, `phone` and `note`. While saving the button is disabled and shows "Saving…".
  - After saving, the card shows the new values and the new total price returned by the database, and the message "Booking updated."
  - "Cancel editing" closes the form without changes.
- Delete:
  - Asks for confirmation first: "Delete this booking for <tour title>? This cannot be undone." Choosing No/Cancel changes nothing.
  - After confirming, the booking is removed from the database and from the list, and the message "Booking deleted." is shown.
- If an admin has changed the status meanwhile (the booking is no longer Pending), saving or deleting changes nothing in the database. The page shows "This booking can no longer be changed." and reloads the list.
- Messages:
  - While loading: "Loading your bookings…"
  - No bookings: "You have no bookings yet." with a "Browse tours" link to `/#tours`.
  - Load error: "Could not load your bookings. Please try again."
  - Save or delete error: "Could not save your changes. Please try again." / "Could not delete the booking. Please try again."
- Logging out on this page sends the user to the home page.

### Header

- For logged-in users, the header on the home page and on My bookings shows a "My bookings" link next to the user's name and the "Log out" button. Logged-out users do not see the link.

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| tours | id, title, price, start_date, destination_id | read (Tour dropdown, price summary, My bookings list) |
| destinations | id, name, country | read (destination in the Tour dropdown and My bookings list) |
| bookings | user_id, tour_id, travelers, phone, note | create (new booking) |
| bookings | id, user_id, tour_id, travelers, phone, note, total_price, status, admin_comment, created_at | read (only own bookings: success message and My bookings) |
| bookings | travelers, phone, note | update (only own Pending bookings, on My bookings) |
| bookings | the whole row | delete (only own Pending bookings, on My bookings) |
| profiles | id, full_name | read own row (name in the header); `bookings.user_id` must match the user's profile |

No new tables or columns. The existing table and column names do not change.

## Security rules

- The feature depends on the existing rules in `supabase/migrations/002_security.sql`:
  - RLS policy "Customers can create own bookings": a user can insert a booking only when `user_id` is their own id (`auth.uid()`).
  - RLS policy "Customers can read own bookings": a customer can read only their own bookings.
  - RLS policy "Customers can update own pending bookings": a customer can change only their own bookings, only while the status is Pending, and cannot move a booking to another user.
  - RLS policy "Customers can delete own pending bookings": a customer can delete only their own bookings, only while the status is Pending.
  - RLS policies "Anyone can read tours" and "Anyone can read destinations": the Tour dropdown and the tour details in My bookings work.
  - RLS policy "Users can read own profile": the name in the header.
  - Trigger `handle_booking_change`:
    - On insert: always sets `status` to Pending, sets `admin_comment` to empty, and calculates `total_price` as tour price × travelers.
    - On update: calculates `total_price` again, sets `updated_at`, and blocks a customer from changing `status` or `admin_comment`.
    - The customer can never choose their own price, status or admin comment.
  - Table checks: `travelers` is 1 or more, `phone` is required, `tour_id` must be an existing tour.
- The `bookings` GRANTs in `supabase/migrations/004_grants.sql` are needed (select, insert, update and delete for `authenticated`, nothing for `anon`). The file is in `main` (PR #8) and must have been run in the Supabase SQL Editor before testing.
- RLS policy "Admins can read all bookings" lets an admin read every booking. My bookings therefore also asks only for rows with the user's own `user_id`, so an admin sees only their own bookings there. This is a display choice, not a security rule.
- What a user must NOT be able to do, even from the browser console:
  - A logged-out visitor cannot create, read, change or delete any booking.
  - A customer cannot create a booking with another user's `user_id`.
  - A customer cannot create a booking with status Confirmed, with an `admin_comment`, or with a lower `total_price` (the trigger overwrites them).
  - A customer cannot create or save a booking with 0 or negative travelers, or without a phone.
  - A customer cannot read, change or delete other customers' bookings.
  - A customer cannot change or delete their own booking once it is Confirmed or Cancelled.
  - A customer cannot change the `status`, `admin_comment` or `total_price` of their own Pending booking.
- Done only in the browser, for a friendly page, and not security rules: the 1–20 travelers limit, the phone format, the agreement checkbox, hiding past tours, and editing only travelers, phone and note. From the browser console a customer could still book a past tour, or change the tour of their own Pending booking. This is accepted for now: it is the same as deleting the booking and making a new one, the database calculates the price again, and an admin reviews every booking.
- The frontend uses only the Supabase anon key. No new triggers, database functions or policies are needed.

## Pages and UI

- Changed: `index.html`, "Book a trip" section (`id="book"`). New fields, price summary, login message, success message with the "See my bookings" link, and error messages, as described above.
- Changed: the "Book" button on tour cards selects the tour in the form.
- Changed: the header shows a "My bookings" link for logged-in users.
- New: `my-bookings.html`. Same header style, logo, colors and fonts as the other pages. A page title "My bookings", then the list of booking cards. Cards are one column on phones and on desktop, in the existing card style (rounded corners, shadow). Status labels use the existing Aventra Go colors.
- The booking form keeps the existing Aventra Go look: same `booking-form`, `form-row`, `field`, `error` and `btn` styles, colors and fonts. Two columns on desktop, one on phones.
- The header "Book a trip" button still scrolls to the form.
- A logged-out user sees the disabled form with the "Please log in to book a trip" message and Log in / Sign up links. The home page itself is not behind login. Opening `/my-bookings.html` while logged out goes to `/login.html`.
- `vite.config.js` gets the new page `my-bookings.html`, so it is part of the production build.

## Acceptance criteria

### Booking form

- [ ] Logged out, the form is disabled and shows "Please log in to book a trip" with working Log in and Sign up links.
- [ ] Logged in as a customer, the Tour dropdown lists every tour that has not started yet (and tours with no start date), with destination and start date, sorted by start date.
- [ ] A tour given a past start date by hand in the Supabase dashboard disappears from the dropdown after a refresh but is still shown in the tours list. Its "Book" button shows "This tour has already started. Please choose another tour."
- [ ] The phone field is empty when the page opens and after a successful booking.
- [ ] Choosing a tour and changing travelers updates the price summary correctly (e.g. €1,190 × 2 = €2,380).
- [ ] Clicking "Book" on a tour card scrolls to the form with that tour selected.
- [ ] Sending the form with no tour, 0 travelers, 21 travelers, an empty phone, letters in the phone, a note over 500 characters or the agreement box unchecked shows an error under the field and saves nothing.
- [ ] Sending a valid form shows the success message with the tour title, status Pending, the correct total and a "See my bookings" link, and the form is cleared.
- [ ] In the Supabase dashboard, the new row in `bookings` has the customer's `user_id`, the chosen `tour_id`, travelers, phone, note, status Pending, empty `admin_comment` and the correct `total_price`.
- [ ] Clicking the submit button many times quickly creates only one booking.

### My bookings

- [ ] Logged out, opening `/my-bookings.html` goes to the login page.
- [ ] Logged in, the header shows a "My bookings" link that opens the page. Logged out, the link is not shown.
- [ ] The page lists the customer's bookings, newest first, with tour title, destination, start date, travelers, total price, status and the admin comment (when there is one).
- [ ] A customer with no bookings sees "You have no bookings yet." and a "Browse tours" link.
- [ ] Pending bookings have Edit and Delete buttons. After setting a booking to Confirmed (and adding an admin comment) by hand in the Supabase dashboard, it shows Confirmed, the comment, and no buttons.
- [ ] Editing a Pending booking to 3 travelers saves it, and the total price changes to tour price × 3. The change is visible after a refresh and in the Supabase dashboard.
- [ ] Editing with 0 travelers, an empty phone or a note over 500 characters shows an error and saves nothing.
- [ ] Delete asks for confirmation. Choosing Cancel keeps the booking. Confirming removes it from the page and from the database.
- [ ] With the page open, an admin sets a Pending booking to Confirmed in the dashboard. Clicking Save or Delete on it shows "This booking can no longer be changed." and nothing changes in the database.
- [ ] Logging out on My bookings goes to the home page.

### Security

- [ ] Logged out, inserting or reading a booking from the browser console with the anon key fails or returns nothing, and nothing is saved.
- [ ] Logged in as a customer, inserting a booking from the browser console with another user's `user_id` fails with an RLS error.
- [ ] Logged in as a customer, inserting a booking from the browser console with status Confirmed, an `admin_comment` and `total_price` 1 saves a row with status Pending, empty `admin_comment` and the real total price.
- [ ] Logged in as customer A, reading `bookings` from the browser console returns only customer A's bookings, never customer B's. My bookings never shows customer B's bookings.
- [ ] Logged in as customer A, updating or deleting customer B's booking by its id from the browser console changes nothing.
- [ ] Logged in as a customer, updating or deleting their own Confirmed booking from the browser console changes nothing.
- [ ] Logged in as a customer, setting `status` to Confirmed or adding an `admin_comment` on their own Pending booking from the browser console fails with the error "Only an admin can change status and admin_comment".
- [ ] Logged in as a customer, setting `total_price` to 1 on their own Pending booking from the browser console saves the real total price instead.

### General

- [ ] The tours list, destination filter, "Featured destinations" cards, hero search, log in and log out still work.
- [ ] The booking form and My bookings look right on a phone-width screen and on desktop, in the Aventra Go design.
- [ ] Works on the live Vercel link. Refreshing the home page (also with `#book`) and `/my-bookings.html` does not return a 404.

## Out of scope

- Admin pages to review all bookings, change status and add comments (later branch, e.g. `feature/admin-bookings`).
- The admin dashboard.
- Changing the tour of an existing booking on My bookings.
- Returning to My bookings automatically after logging in (login goes to the home page, as today).
- Online payment.
- Email or SMS notifications about a booking.
- Limiting the number of places on a tour.
- A separate tour detail page.
- Using the hero "Quick search" destination and month in the booking form.
- Blocking bookings for past tours, or tour changes on Pending bookings, in the database (no new trigger in this branch).
- Pre-filling the phone from earlier bookings.

## Open questions

None. All questions were answered by the user:
- The tours list (PR #8, with `004_grants.sql`) is merged into `main`, and `main` is merged into this branch.
- Past tours are hidden only in the booking form. No new trigger.
- The phone field always starts empty.
- The agreement checkbox stays, checked only in the browser.
- The hero "Quick search" fills in only Travelers.
- My bookings is part of this branch (new page, own bookings newest first, Edit and Delete only while Pending, delete confirmation, header link, link after a successful booking).
