# Admin Bookings

Branch: `feature/admin-bookings`

## Summary

A new "Admin bookings" page where the admin sees every booking from every customer, filters them, changes their status (Pending, Confirmed, Cancelled) and writes a comment for the customer. Today the admin can only do this by hand in the Supabase dashboard; the customer already sees the status and the comment on My bookings.

## Role

Admin only. A customer who opens the page sees a "no access" message and no booking data. A logged-out visitor is sent to the login page.

## User stories

- As an admin, I want to see all bookings from all customers in one list, newest first, so that I know which trips I must review.
- As an admin, I want to see the customer's name and phone, the tour, the number of travelers and the total price on each booking, so that I can decide and contact the customer.
- As an admin, I want to filter the bookings by status and by tour, so that I can quickly find the Pending ones or all bookings for one trip.
- As an admin, I want to change the status of a booking to Confirmed or Cancelled, so that the customer knows the result.
- As an admin, I want to write or change a comment on a booking, so that the customer sees a message from Aventra Go on My bookings.
- As an admin, I want a link to the page in the header, so that I can open it from any page.
- As a customer, I want the admin page to be closed to me, so that nobody but the agency sees my phone and my bookings.

## Functional requirements

### Access

- New page `admin-bookings.html`, added to `vite.config.js`.
- Logged-out user: the page sends them to `/login.html` right away, before any booking data is loaded.
- Logged-in user whose `profiles.role` is not `admin`: the page shows "You do not have access to this page." with a "Back to home" link to `/`. No bookings are loaded or shown.
- Logged-in admin: the page loads the bookings list.
- Hiding the page from customers is only for a friendly page. The real protection is in the database (see Security rules): even if a customer forces the page open, the database gives them only their own bookings and refuses changes to status and comment.

### Bookings list

- The list shows every booking in the `bookings` table, from all customers, newest first (by `created_at`).
- Each booking shows:
  - Customer full name (from `profiles.full_name`; "Unknown customer" when empty)
  - Phone
  - Tour title
  - Destination as "Name, Country" ("Other" when the tour has no destination)
  - Tour start date ("Flexible dates" when empty)
  - Number of travelers
  - Total price in euros (e.g. "€2,380")
  - Customer note, under the heading "Note from customer". Hidden when empty.
  - Status as a colored label: Pending, Confirmed or Cancelled (the same labels as on My bookings)
  - Admin comment, under the heading "Your comment". Hidden when empty.
  - Date the booking was made (e.g. "Booked on 17 Dec 2026")
  - Date of the last change (e.g. "Updated on 18 Dec 2026"), shown only when it is different from the booking date
- The customer's email is not shown: it is stored in Supabase Auth, not in the four tables, and the frontend cannot read it with the anon key.
- Above the list, a short count line: "Showing 12 bookings (5 Pending)". It follows the active filters.

### Filters

- Status filter: "All statuses" (default), Pending, Confirmed, Cancelled.
- Tour filter: "All tours" (default), then every tour title from the `tours` table, sorted by start date.
- The two filters work together (e.g. only Pending bookings for one tour).
- Changing a filter updates the list right away, without reloading the page.
- When no booking matches the filters: "No bookings match these filters." with a "Clear filters" button that sets both filters back to "All".

### Changing status and comment

- Each booking card has a "Manage" button. It opens a small form inside the card with:
  - Status – a dropdown with Pending, Confirmed and Cancelled, set to the current status.
  - Comment – a text box with the current admin comment. Optional, at most 500 characters. The comment is shown to the customer on My bookings.
- "Save" sends only `status` and `admin_comment`. An empty comment is saved as no comment (the heading is hidden on both pages).
- While saving, the button is disabled and shows "Saving…", so the change cannot be sent twice.
- After saving, the form closes, the card shows the new status label, the new comment and the new "Updated on" date, and the message "Booking updated." is shown.
- "Cancel" closes the form without changes.
- The Status dropdown always offers all three statuses. The admin may move a Confirmed or Cancelled booking back to Pending. The customer can then edit or delete it again on My bookings.
- Validation in the browser, before sending: a status is chosen, the comment is not longer than 500 characters, and when the status is Cancelled the comment is required ("Please add a comment when cancelling a booking."). Errors are shown under the field in the existing error style, and nothing is sent.
- Saving a new status or comment never changes the booking's total price (see Security rules, migration `005_lock_booking_price.sql`).
- If the booking was deleted meanwhile (the customer deleted it while it was Pending), saving shows "This booking no longer exists." and reloads the list.
- The admin cannot change the tour, travelers, phone, note, customer or total price on this page, and cannot delete a booking.

### Messages

- While loading: "Loading bookings…"
- No bookings at all: "There are no bookings yet."
- Load error: "Could not load bookings. Please try again."
- Save error: "Could not save your changes. Please try again."

### Header

- For a logged-in admin, the header on every page shows an "Admin bookings" link next to "My bookings", the user's name and "Log out". Customers and logged-out visitors do not see the link.
- Logging out on the admin page sends the user to the home page.

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| bookings | id, user_id, tour_id, travelers, phone, note, total_price, status, admin_comment, created_at, updated_at | read (all bookings, admin only) |
| bookings | status, admin_comment | update (admin only) |
| profiles | id, full_name | read (all profiles, admin only: customer name on each booking) |
| profiles | id, role | read own row (to decide whether to show the page and the header link) |
| tours | id, title, start_date, destination_id | read (booking details and tour filter) |
| destinations | id, name, country | read (destination on each booking) |

No new tables or columns. The existing table and column names do not change. The function `handle_booking_change` is updated by a new migration (see Security rules).

## Security rules

- The feature depends on the existing rules in `supabase/migrations/002_security.sql`:
  - Function `is_admin()`: true only when the logged-in user's `profiles.role` is `admin`. All admin policies use it.
  - RLS policy "Admins can read all bookings": only an admin can read every booking. A customer still gets only their own bookings ("Customers can read own bookings").
  - RLS policy "Admins can update all bookings": only an admin can change any booking.
  - RLS policy "Admins can read all profiles": only an admin can read every customer's name. A customer reads only their own profile ("Users can read own profile").
  - RLS policies "Anyone can read tours" and "Anyone can read destinations": tour details and the tour filter.
  - Trigger `handle_booking_change`: blocks anyone who is not an admin from changing `status` or `admin_comment` ("Only an admin can change status and admin_comment") and sets `updated_at` on every change.
  - Trigger `prevent_role_change`: nobody can make themselves admin from the app. The admin role is set only by hand in the Supabase dashboard.
- New migration `supabase/migrations/005_lock_booking_price.sql` replaces the function `handle_booking_change` (the trigger itself stays). `002_security.sql` is not changed. The migration is run by hand in the Supabase SQL Editor before testing. The new rule:
  - `total_price` is calculated (tour price × travelers) only on insert, or on an update that changes `travelers` or `tour_id`.
  - Any other update (status, admin comment, phone, note) keeps the old `total_price`, even if the tour's price changed since the booking was made, and even if someone sends another `total_price` from the browser console.
  - When `travelers` or `tour_id` change, the new total uses the tour's current price.
  - Everything else in the function stays the same: Pending and no comment on insert, `updated_at` on update, and the block on customers changing `status` or `admin_comment`.
- The GRANTs in `supabase/migrations/004_grants.sql` are needed (select and update on `bookings` and select on `profiles` for `authenticated`).
- There is no delete policy for admins, so an admin cannot delete bookings. This matches this feature (Cancelled is used instead).
- What a user must NOT be able to do, even from the browser console:
  - A logged-out visitor cannot read or change any booking or profile.
  - A customer cannot read other customers' bookings, names or phone numbers.
  - A customer cannot change the `status` or `admin_comment` of any booking, not even their own.
  - A customer cannot change any booking of another customer.
  - A customer cannot give themselves the admin role.
- Done only in the browser, for a friendly page, and not security rules: hiding the page and the header link from customers, the 500-character comment limit, the required comment for Cancelled, and editing only status and comment. The admin is trusted: from the browser console an admin could still change other columns of a booking, which the "Admins can update all bookings" policy allows.
- The frontend uses only the Supabase anon key. No new triggers or policies are needed; only the existing function `handle_booking_change` is updated.

## Pages and UI

- New: `admin-bookings.html`. Same header style, logo, colors and fonts as the other pages. A page title "Admin bookings", the filter bar (status and tour dropdowns), the count line, then the list of booking cards in the existing card style (rounded corners, shadow), one column on phones and on desktop. Status labels use the same colors as on My bookings.
- Changed: the header (on the home page, My bookings and the admin page) shows an "Admin bookings" link only for admins.
- `vite.config.js` gets the new page `admin-bookings.html`, so it is part of the production build.
- A logged-out user who opens `/admin-bookings.html` goes to `/login.html`. A customer sees "You do not have access to this page." and a "Back to home" link.
- The existing Aventra Go design is kept: same `field`, `error` and `btn` styles, colors and fonts.

## Acceptance criteria

### Access

- [ ] Logged out, opening `/admin-bookings.html` goes to the login page.
- [ ] Logged in as a customer, opening `/admin-bookings.html` shows "You do not have access to this page." and no bookings. The header has no "Admin bookings" link.
- [ ] Logged in as an admin (role set by hand in the Supabase dashboard), the header shows an "Admin bookings" link that opens the page.

### List and filters

- [ ] The admin sees the bookings of at least two different customers, newest first, each with customer name, phone, tour, destination, start date, travelers, total price, note, status, comment and booking date.
- [ ] The status filter "Pending" shows only Pending bookings; "All statuses" shows all again.
- [ ] The tour filter shows only bookings for the chosen tour, and works together with the status filter.
- [ ] Filters that match nothing show "No bookings match these filters." and "Clear filters" brings back the full list.
- [ ] The count line matches the number of cards shown.

### Changing status and comment

- [ ] The admin sets a Pending booking to Confirmed with the comment "See you at the airport at 8:00". After saving, the card shows Confirmed, the comment and an "Updated on" date. The change is still there after a refresh and in the Supabase dashboard.
- [ ] Logged in as that customer, My bookings shows the booking as Confirmed with the comment under "Comment from Aventra Go", and no Edit or Delete buttons.
- [ ] The admin sets a booking to Cancelled; the customer sees Cancelled on My bookings.
- [ ] Clearing the comment and saving hides the comment on both pages.
- [ ] A comment over 500 characters shows an error and saves nothing.
- [ ] Setting Cancelled with an empty comment shows "Please add a comment when cancelling a booking." and saves nothing. With a comment it saves.
- [ ] The admin sets a Confirmed booking back to Pending. Logged in as that customer, My bookings shows Pending with Edit and Delete buttons again.
- [ ] Clicking Save many times quickly saves the change only once and shows no error.
- [ ] Travelers, phone, note and total price of the booking do not change after the admin saves a new status (checked in the Supabase dashboard).

### Locked total price (after running `005_lock_booking_price.sql`)

- [ ] A customer books a tour (e.g. €1,190 × 2 = €2,380). The tour price is changed by hand in the Supabase dashboard to €1,500. The admin confirms the booking: the total stays €2,380.
- [ ] On a Pending booking, the customer changes only the phone or the note on My bookings: the total stays the same.
- [ ] On a Pending booking, the customer changes travelers to 3: the total becomes the tour's current price × 3.
- [ ] Logged in as a customer, setting `total_price` to 1 on their own Pending booking from the browser console keeps the old total price.
- [ ] A new booking still gets status Pending, no admin comment and the correct total price.

### Security

- [ ] Logged in as a customer, reading `bookings` from the browser console returns only their own bookings, never other customers' bookings.
- [ ] Logged in as a customer, reading `profiles` from the browser console returns only their own profile.
- [ ] Logged in as a customer, setting `status` to Confirmed or adding an `admin_comment` on any booking (their own or another customer's) from the browser console fails or changes nothing.
- [ ] Logged in as a customer, setting their own `role` to `admin` from the browser console fails with "You cannot change the role".
- [ ] Logged out, reading `bookings` or `profiles` from the browser console with the anon key returns nothing.

### General

- [ ] The home page, tours list, booking form, My bookings, log in and log out still work for customers.
- [ ] The admin page looks right on a phone-width screen and on desktop, in the Aventra Go design.
- [ ] Works on the live Vercel link. Refreshing `/admin-bookings.html` does not return a 404.

## Out of scope

- The admin dashboard with totals and charts (later branch, e.g. `feature/dashboard`).
- Managing tours and destinations (add, edit, delete) from the app.
- Deleting bookings as admin.
- Changing the tour, travelers, phone or note of a booking as admin.
- Showing the customer's email (it is in Supabase Auth, not in the app tables).
- Searching bookings by customer name or phone, and paging through a long list.
- Email or SMS notifications to the customer when the status changes.
- Making a user an admin from the app (stays by hand in the Supabase dashboard).

## Open questions

None. All questions were answered by the user:
- The total price must stay the same after booking. It is calculated only on insert, or when `travelers` or `tour_id` change. New migration `005_lock_booking_price.sql` updates `handle_booking_change`; `002_security.sql` is not changed. The user runs it in the Supabase SQL Editor.
- The admin can move a booking back to Pending.
- A comment is required when the admin sets Cancelled, checked only in the admin form, with no new trigger.
