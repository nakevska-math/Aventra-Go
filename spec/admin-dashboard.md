# Admin Dashboard

Branch: `feature/admin-dashboard`

## Summary

A new admin area with two tabs: "Overview", a clean dashboard with the agency's key numbers (revenue, active bookings, travelers, tours) and small statistics sections, and "Bookings", the existing Admin bookings page. The header gets a single "Admin" link instead of several admin buttons, and the Bookings page gets a destination filter. Today the admin can only count these numbers by hand.

## Role

Admin only. A customer who opens an admin page sees a "no access" message and no data. A logged-out visitor is sent to the login page.

## User stories

- As an admin, I want to see the revenue from Confirmed bookings, so that I know how much the agency has earned.
- As an admin, I want to see how many bookings are active (Pending + Confirmed) and how many travelers they bring, so that I can plan the trips.
- As an admin, I want to see how many bookings are in each status, so that I know how much work is waiting for me.
- As an admin, I want to see travelers per destination and the most booked tours, so that I know which trips sell best.
- As an admin, I want to see the 5 newest bookings, so that I notice new bookings quickly.
- As an admin, I want one "Admin" link in the header and two tabs inside the admin area, so that the header stays tidy and I can switch between Overview and Bookings in one click.
- As an admin, I want to filter bookings by destination, so that I can see all bookings for one place.
- As a customer, I want the admin area to be closed to me, so that nobody but the agency sees the agency's numbers and other customers' bookings.

## Functional requirements

### Terms used on the dashboard

- **Active bookings**: bookings with status Pending or Confirmed. Cancelled bookings are never active.
- **Revenue**: the sum of `total_price` of Confirmed bookings only. A booking with no `total_price` counts as €0.
- **Travelers**: the sum of `travelers` of active bookings.

### Header and admin tabs

- For a logged-in admin, the header shows only ONE admin link, "Admin", next to "My bookings", the user's name and "Log out". It opens `/admin-dashboard.html`. The old "Admin bookings" header link is removed.
- On the two admin pages the header is minimal: only the user's name, "Admin" and "Log out" (no "Back to home" and no "My bookings"; the logo leads home).
- The "Admin" link is marked as the current page on both admin pages (dashboard and Admin bookings).
- Customers and logged-out visitors do not see the "Admin" link.
- Both admin pages show two simple tabs at the top of the content, under the header: "Overview" (`/admin-dashboard.html`) and "Bookings" (`/admin-bookings.html`). The tab of the open page is highlighted.
- The tabs are shown only to admins (not on the "no access" message).

### Access (both admin pages)

- New page `admin-dashboard.html`, added to `vite.config.js`.
- Logged-out user: the page sends them to `/login.html` right away, before any data is loaded.
- Logged-in user whose `profiles.role` is not `admin`: the page shows "You do not have access to this page." with a "Back to home" link to `/`. No numbers or bookings are loaded or shown.
- Logged-in admin: the page loads its data.
- Hiding the pages from customers is only for a friendly page. The real protection is in the database (see Security rules).

### Overview (dashboard)

**Row of 4 number cards** (4 in a row on desktop, 2 on tablets, 1 on phones). Each card has a small icon, a big number, a short label and a small note that explains the rule:

1. **Revenue**: sum of `total_price` of Confirmed bookings, in euros (e.g. "€12,450"). Note: "From Confirmed bookings".
2. **Active bookings**: number of Pending + Confirmed bookings. Note: "Pending + Confirmed".
3. **Travelers**: sum of `travelers` of active bookings. Note: "In active bookings".
4. **Tours**: number of rows in `tours`. Note: "In the catalogue".

**Statistics sections** under the cards, each a small white box with a title:

- **Bookings per status**: a donut (ring) chart made with CSS `conic-gradient` only (no chart library), with the total number of bookings in the middle. Colors: Pending coral, Confirmed teal, Cancelled red. Next to it a legend with all three statuses, always in this order, also when a count is 0: color dot, status, count and percentage of all bookings (rounded, so the sum can be 99% or 101%). No bookings: a grey ring with 0. The ring has an `aria-label` with the same numbers for screen readers.
- **Travelers per destination**: one row per destination that has travelers in active bookings, as "Name, Country" ("Other" for tours with no destination). Each row: the name, a horizontal bar and the number of travelers. Sorted highest first. When there are none: "No travelers yet."
- **Most booked tours**: the top 5 tours by number of active bookings (ties: more travelers first, then by title). Each row: tour title, a horizontal bar and the number of active bookings, with the travelers as a small note (e.g. "7 travelers"). Tours with 0 active bookings are not shown. When there are none: "No bookings yet."
- **Latest 5 bookings**: a clean table of the 5 newest bookings (by `created_at`), any status, with the columns Customer, Tour, Travelers, Total, Date and Status. On phones each row becomes a small card. Each row: customer full name ("Unknown customer" when empty), tour title, travelers, total price, status label and booking date (e.g. "17 Dec 2026"). Phone, note and admin comment are not shown. When there are none: "There are no bookings yet."

**Design**: modern, clean and easy to read: white cards and sections with soft shadows and rounded corners (24px) on a light sand background, plenty of white space, the existing Aventra Go colors and fonts, and no extra buttons. "Most booked tours" and "Latest 5 bookings" use the full width. The only clickable parts are the tabs and the header. The numbers are loaded when the page opens; reloading the page shows the newest numbers.

**Messages**:
- While loading: each card shows "…" and each section shows "Loading…".
- Load error: "Could not load the dashboard. Please try again later." A card or section that could not load shows "Could not load" instead of a wrong number.
- No data: the cards show €0 / 0 and the sections show their empty messages.

### Bookings tab (changes to the existing Admin bookings page)

- The page title and everything else stay as they are; the "Overview / Bookings" tabs are added at the top.
- New **Destination** filter next to the Status filter: "All destinations" (default), then every destination that has at least one tour, as "Name, Country", sorted by name, and "Other" at the end only when a tour has no destination.
- Filter order: Status, Destination, Tour.
- The three filters work together (e.g. Pending bookings for one destination). Changing a filter updates the list right away.
- The count line ("Showing 12 bookings (5 Pending)") follows all three filters.
- "Clear filters" sets all three filters back to "All".

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| bookings | id, user_id, tour_id, travelers, total_price, status, created_at | read (all bookings, admin only: dashboard) |
| bookings | as today on Admin bookings | read, update status and admin_comment (unchanged) |
| profiles | id, full_name | read (all profiles, admin only: customer name in Latest bookings) |
| profiles | id, role | read own row (to show the admin pages, the tabs and the header link) |
| tours | id, title, destination_id | read (Tours card, Most booked tours, Latest bookings, destination filter) |
| destinations | id, name, country | read (Travelers per destination, destination filter) |

The dashboard only reads data. It never creates, updates or deletes anything.

No new tables, columns, views or migrations. The existing table and column names do not change.

## Security rules

- The feature depends on the existing rules in `supabase/migrations/002_security.sql`:
  - Function `is_admin()`: true only when the logged-in user's `profiles.role` is `admin`. All admin policies use it.
  - RLS policy "Admins can read all bookings": only an admin can read every booking. A customer still gets only their own bookings ("Customers can read own bookings").
  - RLS policy "Admins can read all profiles": only an admin can read every customer's name. A customer reads only their own profile ("Users can read own profile").
  - RLS policies "Anyone can read tours" and "Anyone can read destinations": tour titles and destinations.
  - RLS policy "Admins can update all bookings" and trigger `handle_booking_change`: unchanged, used by the Bookings tab.
  - Trigger `prevent_role_change`: nobody can make themselves admin from the app. The admin role is set only by hand in the Supabase dashboard.
- The GRANTs in `supabase/migrations/004_grants.sql` are needed (select on `bookings` and `profiles` for `authenticated`).
- `supabase/migrations/005_lock_booking_price.sql` keeps `total_price` locked, so a customer cannot change their own total from the browser console and change the revenue number.
- If a database view or function is ever added for the dashboard, it must use `security_invoker = true` (so RLS still applies) and be granted only to `authenticated`, or, if it is `security definer`, check `is_admin()` first and return nothing otherwise.
- What a user must NOT be able to do, even from the browser console:
  - A logged-out visitor cannot read any booking or profile, so cannot see any dashboard number.
  - A customer cannot read other customers' bookings, names or prices, so cannot calculate the agency's revenue or counts. The same queries as a customer return only their own bookings and their own profile.
  - A customer cannot give themselves the admin role.
  - Nobody can change data through the dashboard: it has no create, update or delete actions.
- Done only in the browser, for a friendly page, and not security rules: hiding the admin pages, the tabs and the "Admin" header link from customers.
- The frontend uses only the Supabase anon key. No new triggers or policies are needed.

## Pages and UI

- New: `admin-dashboard.html` (tab "Overview"). Same header, logo, colors and fonts as the other pages. Eyebrow "Aventra Go team", title "Overview", the tabs, the row of 4 number cards, then the four statistics sections in a tidy grid (two per row on desktop, one per row on phones).
- Number cards use the card design from `.claude/skills/new-dashboard-card/SKILL.md` (white card, coral left border, small uppercase title, big navy number, small muted note).
- Bars use the existing colors: status bars use the status label colors; other bars use teal. No chart library.
- Money uses the same euro format as Admin bookings (e.g. "€2,380").
- Changed: `admin-bookings.html` gets the tabs and the Destination filter.
- Changed: the header on every page shows one "Admin" link for admins instead of "Admin bookings".
- `vite.config.js` gets the new page `admin-dashboard.html`.
- A logged-out user who opens `/admin-dashboard.html` goes to `/login.html`. A customer sees "You do not have access to this page." and a "Back to home" link.
- The existing Aventra Go design is kept: no new colors, fonts or logo changes.

## Acceptance criteria

### Header, tabs and access

- [ ] Logged in as an admin, the header shows exactly one admin link, "Admin", which opens the dashboard. There is no "Admin bookings" link in the header.
- [ ] On both admin pages the tabs "Overview" and "Bookings" are shown, the open tab is highlighted, and each tab opens its page.
- [ ] Logged in as a customer, the header has no "Admin" link, and opening `/admin-dashboard.html` or `/admin-bookings.html` shows "You do not have access to this page.", no tabs and no data.
- [ ] Logged out, opening `/admin-dashboard.html` goes to the login page.

### Dashboard numbers match the data

Every number is checked against the same rule run as SQL in the Supabase SQL Editor (it sees all rows).

- [ ] Revenue matches the sum of `total_price` of Confirmed bookings.
- [ ] Active bookings matches the count of Pending + Confirmed bookings.
- [ ] Travelers matches the sum of `travelers` of Pending + Confirmed bookings.
- [ ] Tours matches the number of tours.
- [ ] Bookings per status shows the right count for Pending, Confirmed and Cancelled, and the three add up to all bookings.
- [ ] Travelers per destination matches the SQL per destination, and its numbers add up to the Travelers card.
- [ ] Most booked tours shows the right top 5 tours with the right active bookings and travelers.
- [ ] Latest bookings shows the 5 newest bookings, newest first, with the right customer, tour, travelers, price and status.
- [ ] The longest bar in each section belongs to the largest number, and a 0 has no bar.

### Numbers follow changes

- [ ] The admin confirms a Pending booking on the Bookings tab. After reloading the Overview: Revenue goes up by its total, Active bookings and Travelers stay the same, and Pending/Confirmed in Bookings per status change by 1.
- [ ] The admin cancels a Confirmed booking: Revenue, Active bookings and Travelers go down by that booking's amounts.
- [ ] A customer makes a new booking: after reloading, Active bookings goes up by 1, Travelers by its travelers, and it is first in Latest bookings.
- [ ] Changing a tour's price in the Supabase dashboard does not change Revenue for existing bookings.

### Destination filter on Bookings

- [ ] Choosing a destination shows only bookings for tours in that destination; "All destinations" shows all again.
- [ ] The destination filter works together with the status and tour filters, and the count line matches the cards shown.
- [ ] "Clear filters" resets all three filters.
- [ ] Changing status and comment still works as before.

### Security

- [ ] Logged in as a customer, reading `bookings` from the browser console returns only their own bookings.
- [ ] Logged in as a customer, reading `profiles` from the browser console returns only their own profile.
- [ ] Logged in as a customer, setting their own `role` to `admin` from the browser console fails with "You cannot change the role".
- [ ] Logged out, reading `bookings` or `profiles` from the browser console with the anon key returns nothing.

### General

- [ ] The dashboard is tidy and readable on a phone-width screen and on desktop, in the Aventra Go design, with no extra buttons.
- [ ] The home page, tours list, booking form, My bookings, log in and log out still work.
- [ ] `npm run build` passes.
- [ ] Works on the live Vercel link. Refreshing `/admin-dashboard.html` and `/admin-bookings.html` does not return a 404.

## Out of scope

- Chart libraries and complex charts (only CSS bars).
- Date range filters and comparing periods.
- Exporting numbers (CSV, Excel, PDF).
- A refresh button or live auto-refresh (reload the page instead).
- Changing bookings from the dashboard (stays on the Bookings tab).
- Managing tours and destinations from the app (later branch).
- Customer email addresses (they are in Supabase Auth, not in the app tables).
- New database views, functions or migrations.

## Open questions

None. All questions were answered by the user:
- Revenue counts only Confirmed bookings.
- "Active bookings" = Pending + Confirmed (not Cancelled).
- Latest bookings shows 5 rows.
- No chart library: simple horizontal CSS bars for bookings per status, travelers per destination and most booked tours.
- One "Admin" link in the header opens the dashboard; inside the admin area two tabs: "Overview" and "Bookings".
- Added: a destination filter on the Bookings tab, next to the status filter.
- Assumption to confirm: the "Travelers" card counts travelers in active bookings (Pending + Confirmed), the same rule as "Active bookings".

## Update: report look (branch `feature/dashboard`)

The Overview tab was redesigned as a report. It replaces the parts above where they differ:

- **Filters**: period buttons Full year / Half year / Quarter / 30 days (each ends today, Full year is the default) and status chips All / Pending / Confirmed / Cancelled with counts. "Reset filters" brings back Full year and All. A booking belongs to the day it was made (`created_at`).
- **Number cards**: Revenue (Confirmed), Bookings, Travelers (active bookings) and **Cancelled bookings**, which replaces the "Tours" card (a tour count has no dates, so it cannot be compared with the year before). Each card shows the change against the same dates one year earlier (green when better, red when worse, "—" when the year before has no data) and a small sparkline. Clicking a card shows its figure in the line chart.
- **Line chart**: the chosen figure, each point = the 7 days up to that day; this year as a full line, the year before dashed. Tooltip on hover; keyboard: focus the chart and use the arrow keys (Shift = a week).
- **Bookings per status**: SVG donut with a legend; hover or click a status to hold it in view.
- **Most booked tours** (top 6, active bookings) as bars with a mark for the year before; **Travelers per destination** (top 6) as columns, this year and the year before.
- **Bookings table** (replaces "Latest 5 bookings"): every booking of the period, search by customer, tour or destination, status filter with counts, sortable columns, 10 rows per page.
- No new tables, views or migrations; the same RLS rules apply.
