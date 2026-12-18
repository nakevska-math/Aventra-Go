# New Look for Sign up (Welcome Screen) and Log in (Smoky Glass)

Branch: `feature/auth-welcome-screen`

## Summary

Give the two account pages a modern, travel-app look:

- **Sign up** looks like a mobile "welcome screen": a travel photo across the top of the card with a soft curved bottom edge, a big centred title with "Aventra Go" highlighted, a short description, the form, a full-width main button and a small "Already have an account? Log in" link, all appearing with a gentle entry animation.
- **Log in** (the "Welcome back" page with the demo admin account) has a dark full-page background with slowly moving smoke in the Aventra Go colors, and the login form sits in the centre on a "glass" card (see-through, with the background blurred behind it).

The pages keep working exactly as they do now; only the look and the motion change.

The reference designs were React components (framer-motion, shadcn/ui, `SmokeyBackground` / `LoginForm`). This app uses plain HTML, CSS and JavaScript (no React, no new libraries), so the same look and motion are rebuilt with plain CSS and a small plain-JavaScript canvas for the smoke. The reference brand name ("Doorin"), its text and its external photo are **not** copied: the pages use Aventra Go's own name, text, fonts, colors and photos from `image/`.

## Role

Both. Visitors (logged out) see these pages to sign up or log in; customers and admins use the same Log in page.

## User stories

- As a visitor, I want the Sign up page to feel welcoming and look like a travel app, so that I want to create an account.
- As a customer or admin, I want the Log in page to look striking and modern, so that logging in feels like part of the travel experience.
- As a visitor trying the app, I want to see the demo admin email and password on the Log in page, so that I can try the admin area.
- As a visitor, I want to switch between Log in and Sign up with one clear link, so that I don't get lost.
- As a user who is sensitive to motion, I want the animations and the moving smoke to stop when my device asks for reduced motion, so that the page is comfortable to use.

## Functional requirements

### Sign up page — welcome screen look

- **Card layout, from top to bottom:**
  1. A travel photo (`image/im01.jpeg`, Santorini) across the full width of the card, with a curved (elliptical) bottom edge.
  2. The eyebrow line "Start exploring".
  3. A big centred title in the Aventra Go heading font: "Welcome to **Aventra Go**", with "Aventra Go" in `--teal-dark`.
  4. A short centred description in a softer text color: "Discover and book unforgettable tours with Aventra Go."
  5. The form fields, exactly as today: Full name (at least 2 characters), Email (valid format), Password (at least 6 characters) with the eye button and the hint "At least 6 characters."
  6. A full-width, large main button "Create account".
  7. A small centred link "Already have an account? **Log in**" (goes to `/login.html`); the bold part is `--teal-dark`.
- **Photo:** imported so Vite copies it into the build. It is decorative, so it has an empty alt text; its height is limited so the form is not pushed far below the fold on a normal laptop screen.
- **Entry animation (plain CSS):**
  - The photo slides down a little from above and fades in (about 0.8 s, soft "spring-like" ease-out).
  - Then the eyebrow and title, the description, the form, the main button and the secondary link each fade in and slide up a short distance, one after the other, about 0.2 s apart.
  - The animation runs once when the page opens; it does not repeat while typing.
- **Responsive:** on phones the card fills the screen width; on bigger screens it stays a centred card (about 440 px wide) with rounded corners and a soft shadow.

### Log in page — smoky background and glass form

- **Background:** the whole page is dark navy (`--navy`), with soft clouds of smoke in `--teal` and `--aqua` that slowly drift and swirl. It is drawn on a `<canvas>` (a drawing area) with a small plain-JavaScript file. If the browser cannot draw it, the page shows a still navy-to-teal gradient instead.
- **Glass card** in the centre of the screen: see-through navy glass with a thin light border, the smoke blurred behind it, rounded corners and a soft shadow. It contains, from top to bottom:
  1. The eyebrow "Welcome back".
  2. The title "Log in to **Aventra Go**" (light text, "Aventra Go" in `--aqua`) and the line "Log in to see your trips and bookings."
  3. The **Demo admin account** box: Email `admin@aventrago.com`, Password `Admin123!`, restyled to fit the glass card.
  4. The Email and Password fields with an icon at the start (envelope / lock) and the eye button on Password; light text on see-through fields.
  5. A full-width "Log in" button (coral with navy text, as everywhere in the app).
  6. "Don't have an account? **Sign up**" (goes to `/signup.html`).
- All text on the dark background is light and easy to read; error messages use a light red that is readable on navy.
- The header ("← Back to home") and the small footer with the GitHub link stay, but become see-through so the smoke shows behind them.
- The card fades in and slides up a little when the page opens.

### Both pages — behaviour stays the same as the `auth` spec

- Wrong email or password shows the error message; sign up shows "Check your email to confirm your account" when email confirmation is on.
- A successful log in or sign up goes to the home page; a logged-in user who opens these pages is sent to the home page.
- The eye button shows and hides the password.
- With `prefers-reduced-motion`: no entry animations, and the smoke is drawn once and stands still.

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| auth.users (Supabase Auth) | email, password, raw_user_meta_data.full_name | create (sign up), read (log in) — unchanged |
| profiles | id, full_name, role | create by trigger `handle_new_user`; read own row — unchanged |

No new tables or columns. No migration is needed.

## Security rules

- No change to security: this feature only changes HTML, CSS and a decorative background script on the Log in and Sign up pages.
- The role is still never chosen by the user: the trigger `handle_new_user` always sets `customer`, and `prevent_role_change` blocks changes from the app. The new design must not add any field for role.
- RLS on `profiles` stays: a user can read only their own profile.
- The demo admin box shows a demo account on purpose (it already exists today). It only works because the admin role is set in the database; nothing in the frontend gives admin rights.
- The frontend still uses only the Supabase anon key; no service_role key anywhere.
- No new outside libraries (no React, framer-motion, Tailwind, shadcn or WebGL libraries) and no photos loaded from outside sites.

## Pages and UI

- `signup.html`: new welcome card (curved photo, title with highlighted brand name, description, "Create account" button, link to Log in).
- `login.html`: smoky canvas background, glass card with the demo admin box, fields with icons, "Log in" button, link to Sign up; see-through header and footer.
- New `js/smokey-background.js`: draws the moving smoke on the canvas; still picture with `prefers-reduced-motion`; gradient fallback when drawing is not possible.
- `css/style.css`: styles for the welcome card and for the smoky glass page. Uses the existing palette variables and the Aventra Go fonts (Fraunces for headings, Inter for text) and logo.
- `js/auth.js` keeps the same form ids, field names and message element, so the logic does not change.
- Logged-out user: sees both pages normally (these are the public pages). Logged-in user: is sent to the home page, as now.
- Update CLAUDE.md (login.html, signup.html and the new script) to describe the new look.

## Acceptance criteria

- [ ] `/signup.html` shows a card with the Santorini photo at the top with a curved bottom edge, "Welcome to Aventra Go" with "Aventra Go" in teal, the description, Full name, Email and Password, a full-width "Create account" button and "Already have an account? Log in".
- [ ] On Sign up, the photo slides down and fades in, then the title, description, form, button and link appear one after another.
- [ ] `/login.html` shows a dark page with slowly moving teal/aqua smoke and a glass card in the middle with "Welcome back", the demo admin box, Email and Password with icons, a full-width "Log in" button and "Don't have an account? Sign up".
- [ ] All text on the Log in page is easy to read on the dark background, also where the smoke is brightest.
- [ ] With "reduce motion" turned on in the operating system, nothing slides or fades on either page and the smoke stands still.
- [ ] Sign up still works: a new account is created and the new row in `profiles` has role `customer`.
- [ ] Log in still works for a customer and for the demo admin (admin@aventrago.com / Admin123!); a wrong password still shows the error message; the eye button still shows and hides the password.
- [ ] Security check: in the browser console, a logged-in customer runs an update of their own `profiles.role` to `admin` and it is refused (the role stays `customer`).
- [ ] Security check: a logged-in customer can read only their own row in `profiles` from the browser console.
- [ ] On a phone-sized screen both cards fit the width and nothing overflows; on a laptop the whole form and button are visible without scrolling far.
- [ ] `npm run build` succeeds and the Santorini photo is in the build.
- [ ] Works on the live Vercel link, and refreshing `/login.html` or `/signup.html` does not return a 404.

## Out of scope

- A separate onboarding/welcome page before the home page.
- Social login (Google, Apple), "Remember me", "Forgot password" and password reset.
- Changes to the home page, the booking form, My bookings or the admin pages.
- Any change to the database, RLS policies or triggers.

## Open questions

All answered:

- Where the welcome look goes: on the Sign up page. The Log in page gets the smoky background and glass form instead.
- Main button on Sign up: "Create account" (it says what the button does); on Log in it stays "Log in".
- Photo on Sign up: `image/im01.jpeg` (Santorini); it is wide, so it crops well into the curved top.
- Highlight color for "Aventra Go" in the Sign up title: `--teal-dark`, so it does not compete with the coral main button. On the dark Log in page it is `--aqua`.
