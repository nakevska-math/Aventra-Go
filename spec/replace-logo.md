# Replace Logo

Branch: `feature/replace-logo`

## Summary

Replace the current logo (a small coral SVG triangle-in-circle mark plus the text "Aventra**Go**") with the new Aventra Go logo image the owner added in `image/Aventra-Go logo.png`, so the brand looks the same on every page.

## Role

Both: every visitor (logged out, customer and admin) sees the logo in the header and footer.

## User stories

- As a customer, I want to see the real Aventra Go logo on every page, so that the site looks like one trusted brand.
- As an admin, I want the admin pages to show the same logo, so that the admin area feels part of the same site.
- As any visitor, I want to click the logo to go back to the home page, as before.

## Functional requirements

- The new logo image is used in the header logo link on every page: index.html, login.html, signup.html, my-bookings.html, admin-dashboard.html and admin-bookings.html.
- The logo in the big footer of index.html (`.logo--light`) uses the full new logo, with the words "AVENTRA GO", large enough to read.
- Only the "AG" symbol with the small airplane is used from the new image. It replaces both the old SVG mark (`.logo-mark`) and the text "Aventra**Go**": the logo is the symbol alone, with no text next to it. The words "AVENTRA GO" under the symbol in the image are not shown either.
- The image has a transparent background. The web copy is cropped to the "AG" symbol with the airplane, with no wide empty space around it, so the header color shows through.
- On dark backgrounds (the log-in page with the smoke background and the dark footer of index.html), a light version of the same symbol is shown using a CSS filter. No second image file is added.
- Clicking the logo still goes to the home page (index.html: to the top; other pages: to `/`).
- The logo keeps an accessible name: the link keeps `aria-label="Aventra Go home"` and the image has a meaningful alt text ("Aventra Go"), or empty alt when the link already has the label, so screen readers do not read the name twice.
- The image file gets a web-safe name without spaces (for example `image/logo.png`) and is imported or referenced so Vite copies it into the build (same as the hero photos).
- The file is made web-sized: the current file is about 1.2 MB and 1536 × 1024 px; the version used on the site should be small (a few tens of KB), cropped to the useful part of the logo, so the header loads fast.
- Size in the header: about the same height as today's logo (about 40 px on desktop, smaller on mobile, matching the existing `.logo` mobile rule), width follows the image's proportions; the header height does not grow.
- The logo stays readable on every header background: the light mint header, the sticky header after scrolling (`.is-scrolled`), the see-through header on the dark smoke log-in page, and the dark footer.
- Optional: the same logo (a square crop of the mark) is used as the browser tab icon (favicon) on every page.

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| — | — | — |

No database change. No new tables or columns.

## Security rules

- No new Row Level Security policies, triggers or database functions: the feature only changes images, HTML and CSS.
- All existing RLS policies stay exactly as they are; the change must not touch js/auth.js logic, js/supabaseClient.js or the migrations.
- The logo image is a public file; it must not contain or reveal anything secret. No keys are added; .env is not touched.

## Pages and UI

- Changes the header on: index.html, login.html, signup.html, my-bookings.html, admin-dashboard.html, admin-bookings.html.
- Changes the big footer logo on index.html.
- css/style.css: the `.logo` rules are updated for an image (height, no text colors needed for the mark); the rules for `.logo-mark` and `.logo span` are removed or kept only where still used; `.smoke-page .logo` and `.logo--light` still look right on dark backgrounds.
- Everything else in the header stays: "Log in" / "Sign up" or the user area, the "Admin" link for admins, the hamburger menu (☰).
- A logged-out user sees the same logo; nothing about login redirects changes.
- The new image is added to the project in `image/`; CLAUDE.md is updated to say where the logo file is and that it replaces the SVG mark.

## Acceptance criteria

- [ ] On the home page, the header shows the new Aventra Go logo image instead of the old coral triangle mark.
- [ ] The new logo also shows on login.html, signup.html, my-bookings.html, admin-dashboard.html and admin-bookings.html, and in the footer of index.html.
- [ ] Clicking the logo on any page goes to the home page.
- [ ] The header shows only the "AG" symbol with the airplane: no text "Aventra Go" next to it, no old coral mark, and not the words "AVENTRA GO" from the image.
- [ ] The logo is clearly readable on the light header and after scrolling (sticky header).
- [ ] On the dark log-in page and in the dark footer, the symbol shows in a light version (CSS filter) and is clearly readable; no extra logo file is loaded for it (check the Network tab).
- [ ] On a phone-sized screen (about 375 px wide) the logo, the auth buttons and the ☰ button fit on one row without overlapping.
- [ ] The header is not taller than before.
- [ ] With a screen reader (or the browser accessibility panel), the logo link is read once as "Aventra Go home".
- [ ] In the browser Network tab, the logo file is small (well under 100 KB), not the 1.2 MB original.
- [ ] Security check: logged in as a customer, the header still shows "My bookings" and no "Admin" link, and my-bookings.html shows only that customer's own bookings (nothing about roles or RLS changed).
- [ ] Security check: logged in as a customer, opening admin-dashboard.html still shows the "no access" message.
- [ ] `npm run build` works and the logo shows in the built site (the image is in the dist folder).
- [ ] Works on the live Vercel link, the logo loads there, and refreshing any page does not return a 404.

## Out of scope

- Changing the color palette, fonts or any other part of the design.
- Changing the hero carousel photos or the destination card photos.
- Making new logo artwork (redrawing, vectorizing to SVG, animating the logo).
- Any change to the database, RLS, authentication or bookings.

## Open questions

Decided:
- Dark backgrounds (log-in page, dark footer): a light version of the symbol made with a CSS filter, no new file.
- Header: only the "AG" symbol with the small airplane, in place of the old mark and the text "Aventra**Go**" (no text next to it). At header size (about 40 px) the words of the full logo would be about 5 px high and unreadable.
- Big footer of index.html: the full logo with the words "AVENTRA GO" under the symbol, about 120 px high (letters about 15 px), in white on the dark footer.

Still open:
- Should the "AG" symbol also become the favicon (browser tab icon)?
- May the file be renamed from `Aventra-Go logo.png` to `logo.png` (no space), and may a smaller, cropped copy replace the 1.2 MB original in the repository?
