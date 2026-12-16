---
description: Create a feature spec file and branch for the Aventra Go travel agency app from a short idea
argument-hint: Short feature description (e.g. "tour booking form")
allowed-tools: Read, Write, Glob, Bash(git status:*), Bash(git branch:*), Bash(git switch:*)
---

You are helping to spin up a new feature spec for the Aventra Go travel agency web application, from a short idea provided in the user input below. Always adhere to any rules or requirements set out in any CLAUDE.md files when responding.

The project requirements are in CLAUDE.md (stack, roles, database tables and rules). Read it, and the existing feature specs in spec/, before writing the spec. Every feature must match those requirements.

User input: $ARGUMENTS

## High level behavior

Your job will be to turn the user input above into:

- A human friendly feature title in kebab-case (e.g. booking-form)
- A safe git branch name not already taken (e.g. feature/booking-form)
- A detailed markdown spec file under the spec/ directory

Then save the spec file to disk and print a short summary of what you did.

## Step 1. Check the current branch

Check the current Git branch with `git status`, and abort this entire process if there are any uncommitted, unstaged, or untracked files in the working directory. Tell the user to commit or stash changes before proceeding, and DO NOT GO ANY FURTHER.

## Step 2. Parse the arguments

From `$ARGUMENTS`, extract:

1. `feature_title`
   - A short, human readable title in Title Case.
   - Example: "Admin Booking Review".

2. `feature_slug`
   - A git safe slug.
   - Rules:
     - Lowercase
     - Kebab-case
     - Only `a-z`, `0-9` and `-`
     - Replace spaces and punctuation with `-`
     - Collapse multiple `-` into one
     - Trim `-` from start and end
     - Maximum length 40 characters
   - Example: `auth`, `tours-list`, `booking-form`, `admin-bookings`, `dashboard`.

3. `branch_name`
   - Format: `feature/<feature_slug>`
   - Example: `feature/admin-bookings`.

If you cannot infer a sensible `feature_title` and `feature_slug`, ask the user to clarify instead of guessing.

## Step 3. Switch to a new Git branch

Before making any content, switch to a new Git branch from `main` using the `branch_name` derived from `$ARGUMENTS`. If the branch name is already taken (check with `git branch`), append a version number to it: e.g. `feature/admin-bookings-01`.

## Step 4. Draft the spec content

Create a markdown spec document that Plan mode can use directly and save it as `spec/<feature_slug>.md`. Use the exact structure defined in the spec template file here: @spec/template.md.

When filling in the template:

- Use only the table names listed in CLAUDE.md: `destinations`, `profiles`, `tours`, `bookings`, and only columns that exist in `supabase/migrations/`.
- Say which role the feature is for: customer, admin, or both.
- Name every security rule the feature depends on. Security lives in the database (Row Level Security and triggers), never only in the frontend.
- Write acceptance criteria for this feature that can be tested by hand in the browser, including at least one security check (for example: a customer sees only their own bookings).
- Do not add technical implementation details such as code examples.

## Step 5. Final output to the user

After the file is saved, respond to the user with a short summary in this exact format:

Branch: <branch_name>
Spec file: spec/<feature_slug>.md
Title: <feature_title>

Do not repeat the full spec in the chat output unless the user explicitly asks to see it. The main goal is to save the spec file and report where it lives and what branch name to use.