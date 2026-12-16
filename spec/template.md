# <Feature Title>

Branch: `feature/<feature_slug>`

## Summary

One or two sentences: what this feature does and why the app needs it.

## Role

Who uses this feature: customer, admin, or both.

## User stories

- As a <customer / admin>, I want to <action>, so that <benefit>.

## Functional requirements

- What the user can do, step by step.
- Required fields, allowed values and validation (e.g. number of travelers is 1 or more).
- What happens after each action (e.g. the new booking appears in My bookings with status Pending).

## Data

| Table | Columns used | Read / create / update / delete |
|---|---|---|
| | | |

New columns or tables needed, if any (the existing table and column names must not change).

## Security rules

- Which Row Level Security policies this feature depends on.
- What a user must NOT be able to do, even from the browser console.
- Any trigger or database function needed (e.g. customers cannot change status or admin_comment).

## Pages and UI

- Which page or pages this feature adds or changes.
- What the user sees: lists, forms, buttons, filters, messages.
- What a logged-out user sees (pages behind login redirect to the login page).

## Acceptance criteria

- [ ] Check that can be tested by hand in the browser.
- [ ] Security check that can be tested by hand (for example: a customer cannot see another customer's bookings).
- [ ] Works on the live Netlify link, and refreshing the page does not return a 404.

## Out of scope

What this feature does not include (it belongs to a later branch).

## Open questions

Anything that is unclear and must be answered before building.