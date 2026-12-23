---
name: new-dashboard-card
description: Add a new number card (KPI) to the Aventra Go admin dashboard, e.g. total revenue from Confirmed bookings, bookings per status, travelers per destination. Covers the Supabase query, RLS, the card design and how to check the number against the data.
---

# New admin dashboard card

Follow CLAUDE.md first: explain each step in Macedonian (English terms + Macedonian translation), show a plan and wait for approval before changing files, work on a feature/<name> branch.

## Step 0. Check the starting point
- If admin-dashboard.html / js/admin-dashboard.js do not exist yet, stop: the dashboard page must be built first (suggest `/spec admin dashboard`). It must follow admin-bookings.html: logged out -> login.html, customer -> "no access" message, and be added to vite.config.js and the admin header links in js/auth.js.
- Ask the user for: the card title, the exact rule for the number (which table, which statuses, what to count/sum), and the format (count, EUR money, list of rows).

## Step 1. Write the query
Tables: destinations, profiles, tours, bookings (never rename). bookings.status is 'Pending' | 'Confirmed' | 'Cancelled'; money is bookings.total_price (can be null; treat as 0).

Pick the simplest option that works:

A. Count only -> count in the database, no rows downloaded:
```js
supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "Confirmed")
```

B. Sum or group by (small data, like now) -> select only the needed columns, then calculate in JS:
```js
supabase.from("bookings").select("total_price").eq("status", "Confirmed")
// rows.reduce((sum, r) => sum + Number(r.total_price ?? 0), 0)
```
Group by: `select("status")` or `select("travelers, tour:tours(destination:destinations(name))")` and add up in an object.

C. Big data or complex math -> a SQL view in a new migration (supabase/migrations/00N_<name>.sql, next number).
- The view MUST be created `with (security_invoker = true)` so RLS still applies, and must be granted only to authenticated.
- Do not use a security definer function unless it checks `public.is_admin()` first and returns nothing otherwise.

Always handle `error` (show a friendly message on the card, e.g. "Could not load") and the empty case (0 or "No data yet").

## Step 2. Respect RLS (security lives in the database)
- Only the anon key from js/supabaseClient.js. Never the service_role key.
- Existing policies already do the job: "Admins can read all bookings", "Admins can read all profiles", "Anyone can read tours/destinations". A customer running the same query gets only their own bookings, so the number is wrong but nothing leaks.
- The frontend role check only shows the "no access" message; it is not the security.
- Any new view/function goes in a migration, is security_invoker (or checks is_admin()), and is listed in CLAUDE.md.

## Step 3. The card in the Aventra Go design
The dashboard has 4 number cards in `.kpi-grid` (admin-dashboard.html). Each card is a `<button>`: clicking it shows its figure in the big line chart. A card only works for a figure that can be added up per booking (a count or a sum), because the page also draws it week by week and against the year before. A figure without dates (e.g. number of tours) does not fit a card: put it in a `.dash-panel` section instead, or talk to the user first.

1. HTML, inside `.kpi-grid` (only `<span>` inside a button):
```html
<button type="button" class="kpi-card dash-item" id="kpi-<name>" data-metric="<name>" aria-pressed="false" style="--i: <next number>">
  <span class="kpi-top">
    <span class="kpi-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><!-- simple line icon --></svg></span>
    <span class="kpi-label">Revenue</span>
    <span class="kpi-radio" aria-hidden="true"><span></span></span>
  </span>
  <span class="kpi-value" data-value><span class="skeleton skeleton--value" aria-hidden="true"></span></span>
  <span class="kpi-foot" data-foot></span>
  <span class="kpi-spark" data-spark aria-hidden="true"></span>
</button>
```
   Icon colors: `.kpi-icon` (light teal), `.kpi-icon--coral`, `.kpi-icon--red`.
2. JS (js/admin-dashboard.js): add the figure to `METRICS` (`label`, `chart` title, `invert` = true when less is better, `value(b)` = how much one booking adds, `format`, `short`, `axis`, `empty` text), add its id to `METRIC_ORDER`, and add its small grey line to `kpiContext()`. buildView() then makes the total, the year before and the weekly line for you; renderKpis() shows it.
3. More than 4 cards: change the grid columns in css/style.css (`.kpi-grid`) and check tablet and phone.

Grouped data (per status, per destination) does not go in a card: add a `.dash-panel` section with `.panel-head` (title, `.panel-sub` and a `.year-key`). Statuses use the SVG donut (`renderDonut`), lists use bars (`renderTours`) or columns (`renderDestinations`). No chart library.

Design rules: only existing variables and fonts in css/style.css (white cards with `border: 1px solid var(--line)`, `border-radius: var(--radius)`, `box-shadow: var(--shadow-soft)` on the `--sand` page). Set text with `textContent`, never `innerHTML`. Screen readers get the real number in a `.sr-only` span; only the aria-hidden copy counts up. Money with `Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" })`. Check it on mobile (one column).

## Step 4. Test that the number matches the data
1. Ground truth: run the same rule as SQL in the Supabase SQL Editor (it ignores RLS, so it sees everything), e.g.
   ```sql
   select coalesce(sum(total_price), 0) from bookings where status = 'Confirmed';
   select status, count(*) from bookings group by status;
   ```
2. `npm run dev`, log in as admin -> the card shows the same number.
3. Change the data (confirm one Pending booking on admin-bookings.html) -> reload -> the number changes by the right amount, and matches the SQL again.
4. Log in as a customer -> "no access" message; logged out -> redirect to login.html.
5. Edge cases: no matching rows shows 0 / "No data yet"; null total_price does not break the sum; Cancelled is not counted in revenue.
6. `npm run build` passes.

## Step 5. Finish
Commit with a clear message, update CLAUDE.md (new files, migrations, cards), open a pull request into main.
