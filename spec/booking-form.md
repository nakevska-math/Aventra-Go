# Booking Form

Branch: `feature/booking-form`

## Summary

The "Book a trip" section on the home page becomes a real booking form. A logged-in customer chooses a tour from the database, enters the number of travelers, a phone number and an optional note, and the booking is saved in the Supabase `bookings` table with status Pending. Today the form only checks the fields in the browser and saves nothing.

## Role

Customer (any logged-in user). A logged-out visitor sees the form but is asked to log in before booking. Reviewing and confirming bookings belongs to a later admin feature.

## User stories

- As a customer, I want to choose a tour and book it for a number of travelers, so that Aventra Go can plan my trip.
- As a customer, I want to see the price per person and the total price before I send the booking, so that I know how much the trip costs.
- As a customer, I want to see a clear message after I book, so that I know the booking was saved and is waiting for confirmation.
- As a customer, I want the "Book" button on a tour card to open the form with that tour already chosen, so that I do not have to look for it again.
- As a visitor, I want to be told that I must log in to book, so that I understand why I cannot send the form.

## Functional requirements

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
- Validation in the browser, before sending: a tour is chosen, travelers is a whole number from 1 to 20, phone is filled in and has a valid format, note is not longer than 500 characters. Each error is shown under its field in the existing error style, and nothing is sent.
- On submit, a new row is created in `bookings` with `user_id` (the logged-in user), `tour_id`, `travelers`, `phone` and `note`. The form never sends `status`, `admin_comment` or `total_price`: the database sets status to Pending and calculates the total price.
- While saving, the submit button is disabled and shows "Sending…", so the booking cannot be sent twice.
- After a successful save, the form is cleared (the phone field is empty again) and a success message shows: "Thank you! Your booking for <tour title> is saved with status Pending. Total: €<total_price>." The total shown is the one returned by the database.
- When the save fails (no connection, or the database refuses it), the form keeps the entered values and shows "Could not save your booking. Please try again."
- While tours are loading, the Tour dropdown shows "Loading tours…". When tours cannot be loaded, the form shows "Could not load tours. Please try again." and the submit button is disabled.
- Logged-out visitor: the form is shown but the fields and submit button are disabled, with the message "Please log in to book a trip" and links to Log in and Sign up. After logging in, the user returns to the home page and can book.
- If the session ends while the form is open (e.g. logged out in another tab), submitting shows the "Please log in to book a trip" message instead of an error.

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| tours | id, title, price, start_date, destination_id | read (Tour dropdown and price summary) |
| destinations | id, name, country | read (destination shown in the Tour dropdown) |
| bookings | user_id, tour_id, travelers, phone, note | create (new booking) |
| bookings | id, status, total_price, created_at | read (only the newly created own row, for the success message) |
| profiles | id | used indirectly: `bookings.user_id` must match the user's profile |

No new tables or columns. The existing table and column names do not change.

## Security rules

- The feature depends on the existing rules in `supabase/migrations/002_security.sql`:
  - RLS policy "Customers can create own bookings": a user can insert a booking only when `user_id` is their own id (`auth.uid()`).
  - RLS policy "Customers can read own bookings": a customer can read back only their own bookings.
  - RLS policies "Anyone can read tours" and "Anyone can read destinations": the Tour dropdown works for everyone.
  - Trigger `handle_booking_change` (before insert): always sets `status` to Pending, sets `admin_comment` to empty, and calculates `total_price` as tour price × travelers. The customer cannot choose their own price or status.
  - Table checks: `travelers` is 1 or more, `phone` is required, `tour_id` must be an existing tour.
- The `bookings` GRANTs in `supabase/migrations/004_grants.sql` are needed (insert and select for `authenticated`, nothing for `anon`). The file is in `main` (PR #8) and must have been run in the Supabase SQL Editor before testing.
- What a user must NOT be able to do, even from the browser console:
  - A logged-out visitor cannot create any booking.
  - A customer cannot create a booking with another user's `user_id`.
  - A customer cannot create a booking with status Confirmed, with an `admin_comment`, or with a lower `total_price` (the trigger overwrites them).
  - A customer cannot create a booking with 0 or negative travelers, or without a phone.
  - A customer cannot read other customers' bookings.
- The 1–20 travelers limit, the phone format, the agreement checkbox and hiding past tours are done only in the browser, for a friendly form. They are not security rules. A customer could still book a past tour from the browser console. This is accepted for now, because an admin reviews every booking.
- The frontend uses only the Supabase anon key. No new triggers, database functions or policies are needed.

## Pages and UI

- Changed: `index.html`, "Book a trip" section (`id="book"`). New fields, price summary, login message, success and error messages, as described above.
- Changed: the "Book" button on tour cards selects the tour in the form.
- The form keeps the existing Aventra Go look: same `booking-form`, `form-row`, `field`, `error` and `btn` styles, colors and fonts. Two columns on desktop, one on phones.
- The header "Book a trip" button still scrolls to the form.
- A logged-out user sees the disabled form with the "Please log in to book a trip" message and Log in / Sign up links. The home page itself is not behind login.
- No new pages, so `vite.config.js` does not change.

## Acceptance criteria

- [ ] Logged out, the form is disabled and shows "Please log in to book a trip" with working Log in and Sign up links.
- [ ] Logged in as a customer, the Tour dropdown lists every tour that has not started yet (and tours with no start date), with destination and start date, sorted by start date.
- [ ] A tour given a past start date by hand in the Supabase dashboard disappears from the dropdown after a refresh but is still shown in the tours list. Its "Book" button shows "This tour has already started. Please choose another tour."
- [ ] The phone field is empty when the page opens and after a successful booking.
- [ ] Choosing a tour and changing travelers updates the price summary correctly (e.g. €1,190 × 2 = €2,380).
- [ ] Clicking "Book" on a tour card scrolls to the form with that tour selected.
- [ ] Sending the form with no tour, 0 travelers, 21 travelers, an empty phone, letters in the phone, a note over 500 characters or the agreement box unchecked shows an error under the field and saves nothing.
- [ ] Sending a valid form shows the success message with the tour title, status Pending and the correct total, and the form is cleared.
- [ ] In the Supabase dashboard, the new row in `bookings` has the customer's `user_id`, the chosen `tour_id`, travelers, phone, note, status Pending, empty `admin_comment` and the correct `total_price`.
- [ ] Clicking the submit button many times quickly creates only one booking.
- [ ] Security: logged out, inserting a booking from the browser console with the anon key fails, and nothing is saved.
- [ ] Security: logged in as a customer, inserting a booking from the browser console with another user's `user_id` fails with an RLS error.
- [ ] Security: logged in as a customer, inserting a booking from the browser console with status Confirmed, an `admin_comment` and `total_price` 1 saves a row with status Pending, empty `admin_comment` and the real total price.
- [ ] Security: logged in as customer A, reading `bookings` from the browser console returns only customer A's bookings, never customer B's.
- [ ] The tours list, destination filter, "Featured destinations" cards, hero search, log in and log out still work.
- [ ] The form looks right on a phone-width screen and on desktop, in the Aventra Go design.
- [ ] Works on the live Vercel link, and refreshing the home page (also with `#book` in the address) does not return a 404.

## Out of scope

- A "My bookings" page where the customer sees, edits or cancels their bookings (later branch, e.g. `feature/my-bookings`).
- Admin pages to review bookings, change status and add comments (later branch, e.g. `feature/admin-bookings`).
- The admin dashboard.
- Online payment.
- Email or SMS notifications about a booking.
- Limiting the number of places on a tour.
- A separate tour detail page.
- Using the hero "Quick search" destination and month in the booking form.
- Blocking bookings for past tours in the database (no new trigger in this branch).
- Pre-filling the phone from earlier bookings.

## Open questions

None. All questions were answered by the user:
- The tours list (PR #8, with `004_grants.sql`) is merged into `main`, and `main` is merged into this branch.
- Past tours are hidden only in the booking form. No new trigger.
- The phone field always starts empty.
