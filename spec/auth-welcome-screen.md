# Welcome Screen Look for Log in and Sign up

Branch: `feature/auth-welcome-screen`

## Summary

Give the Log in and Sign up pages the look of a modern mobile "welcome screen": a travel photo across the top of the card with a soft curved bottom edge, a big centred title with "Aventra Go" highlighted, a short description, a full-width main button and a small "Already have an account? / Don't have an account?" link under it, all appearing with a gentle entry animation. The pages keep working exactly as they do now; only the look and the motion change.

The reference design was a React + framer-motion + shadcn/ui component. This app uses plain HTML, CSS and JavaScript (no React, no new libraries), so the same look and motion are rebuilt with plain CSS (and a few lines of JS only if needed). The reference brand name ("Doorin"), its text and its external photo are **not** copied: the pages use Aventra Go's own name, text, fonts, colors and photos from `image/`.

## Role

Both. Visitors (logged out) see these pages to sign up or log in; customers and admins use the same Log in page.

## User stories

- As a visitor, I want the Sign up page to feel welcoming and look like a travel app, so that I want to create an account.
- As a customer or admin, I want the Log in page to look clean and friendly, so that logging in feels quick and easy.
- As a visitor, I want to switch between Log in and Sign up with one clear link, so that I don't get lost.
- As a user who is sensitive to motion, I want the animation to be turned off when my device asks for reduced motion, so that the page is comfortable to use.

## Functional requirements

- **Card layout (both pages), from top to bottom:**
  1. A travel photo across the full width of the card, with a curved (elliptical) bottom edge, like the reference design.
  2. An eyebrow line (as now: "Welcome back" on Log in, "Start exploring" on Sign up).
  3. A big centred title in the Aventra Go heading font with the brand name highlighted, e.g. "Welcome back to **Aventra Go**" (Log in) and "Welcome to **Aventra Go**" (Sign up).
  4. A short centred description in a softer text color (one sentence, e.g. "Discover and book unforgettable tours with Aventra Go.").
  5. The form fields, exactly as today (see below).
  6. A full-width, large main button: "Log in" on Log in, "Create account" on Sign up.
  7. A small centred secondary link: on Sign up "Already have an account? **Log in**" (goes to `/login.html`); on Log in "Don't have an account? **Sign up**" (goes to `/signup.html`). The bold part uses the brand color.
- **Form behaviour stays the same as the `auth` spec:**
  - Sign up: Full name (at least 2 characters), Email (valid format), Password (at least 6 characters), with the eye button to show or hide the password and the hint "At least 6 characters."
  - Log in: Email and Password with the eye button; wrong email or password shows the error message.
  - The demo admin box on the Log in page stays (it may be restyled to fit the new card).
  - Error messages, the "Check your email to confirm your account" message, the redirect to the home page after success and the redirect away when already logged in all keep working.
- **Photo:** one photo from the existing `image/` folder per page, imported so Vite copies it into the build: `image/im01.jpeg` (Santorini) on Sign up and `image/im05.jpeg` (Marrakech at sunset) on Log in. It is decorative, so it has an empty alt text; it must not push the form below the fold on a normal laptop screen (the photo height is limited).
- **Entry animation (plain CSS):**
  - The photo slides down a little from above and fades in (about 0.8 s, soft "spring-like" ease-out).
  - Then the title, the description, the form, the main button and the secondary link each fade in and slide up a short distance, one after the other, about 0.2 s apart.
  - The animation runs once when the page opens; it does not repeat while typing.
  - With `prefers-reduced-motion`, everything is shown at once with no movement.
- **Responsive:** on phones the card fills the screen width (like the mobile welcome screen in the reference); on bigger screens it stays a centred card (about 420–480 px wide) with rounded corners and a soft shadow.
- The header ("← Back to home") and the small footer with the GitHub link stay on both pages.

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| auth.users (Supabase Auth) | email, password, raw_user_meta_data.full_name | create (sign up), read (log in) — unchanged |
| profiles | id, full_name, role | create by trigger `handle_new_user`; read own row — unchanged |

No new tables or columns. No migration is needed.

## Security rules

- No change to security: this feature only changes HTML and CSS of the Log in and Sign up pages.
- The role is still never chosen by the user: the trigger `handle_new_user` always sets `customer`, and `prevent_role_change` blocks changes from the app. The new design must not add any field for role.
- RLS on `profiles` stays: a user can read only their own profile.
- The frontend still uses only the Supabase anon key; no service_role key anywhere.
- No new outside libraries (no React, framer-motion, Tailwind or shadcn) and no photos loaded from outside sites.

## Pages and UI

- Changes `login.html` and `signup.html` (new card layout, photo, title with highlighted brand name, description, full-width button, secondary link).
- Changes `css/style.css`: new styles for the welcome card (curved photo, centred text, staggered entry animation, reduced-motion rule). Uses the existing palette variables only (`--teal-dark` for the highlighted brand name "Aventra Go" in the title and for the bold part of the secondary link, navy text on the coral or teal button, `--navy` for the title). Keeps the Aventra Go fonts (Fraunces for headings, Inter for text) and logo.
- `js/auth.js` keeps the same form ids, field names and message element, so the logic does not need to change (only small changes if the photo import needs it).
- Logged-out user: sees both pages normally (these are the public pages). Logged-in user: is sent to the home page, as now.
- Update CLAUDE.md (login.html and signup.html lines) to describe the new look.

## Acceptance criteria

- [ ] Opening `/login.html` shows a card with a travel photo at the top with a curved bottom edge, a centred title with "Aventra Go" highlighted, a short description, the Email and Password fields, a full-width "Log in" button and "Don't have an account? Sign up".
- [ ] Opening `/signup.html` shows the same look with Full name, Email and Password, a full-width "Create account" button and "Already have an account? Log in".
- [ ] The secondary links go to the other page.
- [ ] On page load the photo slides down and fades in, then the title, description, form, button and link appear one after another; with "reduce motion" turned on in the operating system, everything appears at once without movement.
- [ ] Sign up still works: a new account is created and the new row in `profiles` has role `customer`.
- [ ] Log in still works for a customer and for the demo admin; a wrong password still shows the error message; the eye button still shows and hides the password.
- [ ] Security check: in the browser console, a logged-in customer runs an update of their own `profiles.role` to `admin` and it is refused (the role stays `customer`).
- [ ] Security check: a logged-in customer can read only their own row in `profiles` from the browser console.
- [ ] On a phone-sized screen the card fills the width and nothing overflows; on a laptop the whole form and button are visible without scrolling far.
- [ ] The palette colors, the Aventra Go fonts and logo are kept; text is readable on every background (navy text on light colors).
- [ ] `npm run build` succeeds and the photos are in the build.
- [ ] Works on the live Vercel link, and refreshing `/login.html` or `/signup.html` does not return a 404.

## Out of scope

- A separate onboarding/welcome page before the home page (decided: the look goes on the existing Log in and Sign up pages).
- Social login (Google, Apple), "Forgot password" and password reset.
- Changes to the home page, the booking form, My bookings or the admin pages.
- Any change to the database, RLS policies or triggers.

## Open questions

All answered:

- Where the look goes: on the existing Log in and Sign up pages, not a new welcome page (one click less before logging in; the "Book" buttons already lead to `login.html`).
- Main button on Sign up: "Create account" (it says what the button does; the Log in button stays "Log in").
- Photos: `image/im01.jpeg` (Santorini) on Sign up, `image/im05.jpeg` (Marrakech at sunset) on Log in; both are wide, so they crop well into the curved top.
- Highlight color for "Aventra Go" in the title: `--teal-dark`, so it does not compete with the coral main button.
