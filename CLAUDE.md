# Aventra Go — Travel Agency

## Project
Web app for the Aventra Go travel agency. Customers browse tours and make bookings.
An admin manages tours and bookings and sees a dashboard.
Project requirements: this file (CLAUDE.md). Feature specs: spec/<feature>.md.

## Stack
- HTML, CSS and plain JavaScript (no React)
- Vite as the dev server and build tool
- Supabase: Auth (email and password) and Postgres database, through supabase-js
- Vercel for hosting, deployed automatically from the main branch

## Folder structure
- index.html – main page; the header shows only "Log in" and "Sign up" (or the user area) and a hamburger menu (☰, on every screen size) with Destinations, Why us, Reviews and "Book a trip"; no quick search in the hero; no separate Tours section (the tours are on the back of the destination cards)
- Hero (top of index.html): a curved image carousel behind the text (.hero-reel, filled by js/hero-reel.js: one row of photos that moves right to left round the inside of a cylinder, flat in the centre, ends bend toward the viewer and fade out; no layer over the photos (full colour, like the destination cards); no box behind the text either: navy text floats over the photos with a soft white text-shadow; paused with prefers-reduced-motion)
- image/ – photos for the hero carousel (im01.jpeg … im06.jpg); imported in js/hero-reel.js, so Vite copies them into the build
- Logo: image/logo-mark.png (only the "AG" symbol with the airplane, cropped from the original image/Aventra-Go logo.png, transparent background, about 24 KB) is the whole logo in the header of every page, with no "Aventra Go" text next to it; height 40px (34px on phones), because the words of the full logo are unreadable that small. The big footer of index.html shows the full logo with the words "AVENTRA GO" (image/logo-full.png, .logo-full, height 120px, about 72 KB). The link has aria-label="Aventra Go home" and the image alt="". On dark backgrounds (big footer .logo--light, log in page .smoke-page) a CSS filter makes the image white; no extra white file
- login.html – log in page: dark navy page with slowly moving teal/aqua smoke (canvas, js/smokey-background.js) and a see-through "glass" card in the centre ("Welcome back", title "Log in to Aventra Go", demo admin box, email and password with an icon and the eye button, full-width "Log in", link to Sign up); header and footer are see-through; light text, light red errors
- signup.html – sign up page in a "welcome screen" card: image/im01.jpeg on top with a curved bottom edge (clip-path ellipse), "Welcome to Aventra Go" (brand name in --teal-dark), short description, full name, email, password with the eye button, full-width "Create account" and "Already have an account? Log in"; the photo drops in and the rest rises in one after another (.welcome-item, delay from --i)
- Footer: every page has a link to the GitHub repository https://github.com/nakevska-math/Aventra-Go (index.html in its big footer, the other pages in a small footer)
- my-bookings.html – the logged-in user's own bookings (logged out -> login.html)
- admin-dashboard.html – admin only, tab "Overview", a report look: "Report as of <date>", greeting "Welcome back, <first name>" and a one-sentence summary; a filter card with period buttons (Full year / Half year / Quarter / 30 days, each ending today) and status chips (All / Pending / Confirmed / Cancelled, with counts); 4 number cards that are buttons (Revenue from Confirmed, Bookings, Travelers in active bookings, Cancelled bookings) with the change against the same dates a year before (green good, red bad; Cancelled the other way round; "—" when the year before has no data) and a small sparkline; the chosen card is drawn in an SVG line chart (7 days per point, this year full teal-dark line, year before dashed grey, tooltip on hover and arrow keys); an SVG donut for bookings per status (hover/pin a status), bars for most booked tours (teal bar, navy mark = year before), columns for travelers per destination (teal this year, --ice year before); a bookings table for the period with search, status filter, sortable columns and 10 rows per page. A booking counts on the day it was made (created_at). Status colors: Pending yellow --sun (donut --sun-dark), Confirmed teal, Cancelled red. Motion in plain CSS/JS: grey shimmer skeletons while loading, cards fade in 80ms apart, numbers count to their value (real number in a .sr-only span, only the aria-hidden copy animates), the donut draws itself (@property --sweep) and bars/columns grow on the first load; nothing moves with prefers-reduced-motion. No React/Tailwind: the look was taken from a React example and rebuilt in plain JS (logged out -> login.html, customer -> "no access" message)
- admin-bookings.html – admin only, tab "Bookings": all bookings, filters (status, destination, tour), change status and comment (logged out -> login.html, customer -> "no access" message)
- Admin area: the header shows one "Admin" link (admins only) that opens admin-dashboard.html; on the admin pages the header shows only the name, "Admin" and "Log out"; both admin pages have the tabs "Overview" and "Bookings"
- vite.config.js – tells Vite to build every HTML page (add new pages here)
- css/style.css – styles (keep the Aventra Go fonts and logo; colors are CSS variables in :root, palette https://colorhunt.co/palette/6aece126ccc2fff57effb76c: --aqua #6AECE1, --teal #26CCC2, --sun #FFF57E, --coral #FFB76C, plus --navy; use --teal-dark / --coral-text for text on light backgrounds and navy text on teal/orange buttons, because the palette colors are too light for white text; hero and header use a second light palette: --blush #FFD6DC hero background, --mint #CCFBFA header/navbar and stats cards, --ice #B1E5E6 nav link hover and stats border, --rose #F7ADAD eyebrow pill and tagline line, --salmon #F29191 H1 highlight and nav underline; --sun-dark #F2C200 strong yellow for chart slices; these colors are light, so text on them stays navy)
- Arrow buttons (.btn-arrow in css/style.css): a coral text pill + a round pill with an arrow (↗, inline SVG, no icon package); on hover both turn teal (navy text) and the arrow flies out right while a new one comes in from the left; only colors change with prefers-reduced-motion. Used for the main coral buttons: "Book this trip", "Log in" and "See my bookings" in the booking section, and the submit buttons on login.html and signup.html. JS changes only the .btn-arrow-label text, so the arrow stays
- js/main.js – home page behaviour (hamburger menu open/close, sticky header, reviews slider)
- js/hero-reel.js – hero carousel: builds the photo tiles, each cut into 16 thin strips turned round a cylinder so the photo curves; a ResizeObserver sizes the loop; a tile takes the next photo each time it wraps off-screen
- js/auth.js – sign up, log in, log out, the user name, "My bookings" link and (admins only) one "Admin" link in the header, the show/hide password button and the year in the small footer
- js/smokey-background.js – smoke on the log in page: WebGL shader on a full-page canvas in navy, teal and aqua; still picture with prefers-reduced-motion; without WebGL the canvas hides and a CSS gradient shows
- js/booking.js – booking form on the home page, saves a new booking to Supabase; any button with data-tour-id (the "Book" buttons on the flip cards) selects that tour in the form. Look of the booking section (id="book"): one centred white card (max 720px), bold navy labels, 48px inputs with a coral focus outline, helper text and red errors with an icon under the fields, a price summary box (tour, dates, travelers, big total), a full-width coral "Book this trip" button with a short reason under it when it is greyed out; logged out -> a login card (lock icon, "Log in" and "Sign up") instead of the fields; after saving -> a green success box with the total and "See my bookings"
- js/my-bookings.js – My bookings page: list, edit and delete own Pending bookings
- js/admin-dashboard.js – Admin dashboard (Overview): reads all bookings (with customer, tour and destination) once with RLS and calculates everything in the browser (no views or migrations); buildView() makes the numbers for the chosen filters, METRICS lists the 4 card figures (value per booking, format), renderAll() draws the page again after every filter change
- js/admin-bookings.js – Admin bookings page: list all bookings, filter by status, destination and tour, change status and admin comment
- js/destinations.js – destination flip cards on the home page, loaded from Supabase: a grid (3 / 2 / 1 per row), front = photo (destinations.image_url), name, country and "From €...", back = that destination's tours (dates, days, price, "Book"); one real <button> with aria-expanded per card, only one card flipped at a time, no 3D turn with prefers-reduced-motion; "Book" selects the tour in the booking form (logged out -> login.html)
- js/supabaseClient.js – Supabase connection, reads the keys from .env
- vercel.json – Vercel rule: send unknown paths to /index.html
- supabase/migrations/ – SQL for tables, triggers and RLS policies, and seed data (run by hand in the Supabase SQL Editor, in number order). 005_lock_booking_price.sql: total_price is calculated only on insert or when travelers or tour_id change. 006_destination_cards.sql: adds destinations.image_url (photo of the destination card). 007_sample_bookings.sql: 12 demo bookings (note starts with "[demo N]") for the existing customer profiles; sign up demo customers first
- spec/ – spec template and feature specs
- .claude/commands/spec.md – /spec command that creates a feature spec and branch
- .claude/skills/ – custom skills for repeated tasks
- .claude/skills/new-dashboard-card/SKILL.md – skill for adding a new number card to the admin dashboard (query, RLS, design, testing)
- .env – secret keys, never committed
- .env.example – variable names without values

## Roles
- customer: every new sign-up. Sees tours, creates and manages only their own bookings.
- admin: set by hand in the Supabase dashboard, never chosen by the user. Sees all bookings, changes status, adds comments, manages tours, sees the dashboard.

## Database tables
destinations, profiles, tours, bookings. Do not rename them.

## Commands
- npm install – install dependencies
- npm run dev – run the site locally
- npm run build – build for production

## Rules
- I am a beginner. Explain every step simply, in Macedonian, with key technical terms in English followed by the Macedonian translation.
- Show me a plan and wait for my approval before changing files.
- Security lives in the database (Row Level Security and triggers), never only in the frontend.
- The frontend uses only the Supabase anon key. Never use the service_role key anywhere in the code.
- Never commit .env. Keep .env.example up to date with variable names and no values.
- Each feature gets its own branch: feature/<name>. Merge into main through a pull request on GitHub.
- The main branch must always work.
- Commit often, with messages that say what changed.
- Keep the existing Aventra Go design and the color palette above.
- Update this file when the project changes.