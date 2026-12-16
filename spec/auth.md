# Authentication (Sign up, Log in, Log out)

Branch: `feature/auth`

## Summary

Customers create an account and log in with email and password (Supabase Auth), so that later they can make and manage their own bookings. The header shows who is logged in and lets them log out.

## Role

Both. Every new sign-up is a customer. An admin logs in the same way (the admin role is set by hand in the Supabase dashboard).

## User stories

- As a visitor, I want to sign up with my full name, email and password, so that I have an Aventra Go account.
- As a customer or admin, I want to log in with my email and password, so that I can use my account.
- As a logged-in user, I want to see my name in the header and a Log out button, so that I know I am logged in and can leave safely.

## Functional requirements

- Sign up page (`/signup.html`): fields Full name (at least 2 characters), Email (valid format), Password (at least 6 characters).
- Sign up sends `full_name` in the user metadata (`options.data.full_name`). The database trigger `handle_new_user` creates the row in `profiles` with role `customer`.
- If email confirmation is on in Supabase, after sign up the page says "Check your email to confirm your account". If it is off, the user is logged in and goes to the home page.
- Log in page (`/login.html`): fields Email and Password. A wrong email or password shows an error message. A successful login goes to the home page.
- When the user is already logged in, the login and sign up pages send them to the home page.
- Header on the home page: logged out shows "Log in" and "Sign up"; logged in shows the user's full name (from `profiles`) and a "Log out" button.
- Log out ends the session and the header goes back to "Log in" and "Sign up".

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| auth.users (Supabase Auth) | email, password, raw_user_meta_data.full_name | create (sign up) |
| profiles | id, full_name | create by trigger; read own row |

No new tables or columns.

## Security

- The role is never chosen by the user: the trigger always sets `customer`, and `prevent_role_change` blocks changes from the app.
- RLS: a user can read only their own profile.
- Only the anon key is used in the frontend.
