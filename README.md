# SCHOOL X Rebuild — Frontend Foundation

This package replaces the core account/workspace experience and keeps your existing
Firebase setup, School Setup, Students and Classes pages.

## Important
- Firebase project and public web configuration are unchanged.
- Cloudflare Worker URL is unchanged.
- Do NOT delete or replace Worker secrets/environment variables.
- Existing Firestore records are not modified by uploading these files.
- The current Worker source was not included in the ZIP upload, so this package
  does not pretend to upgrade backend routes that have not been inspected.

## Upload
1. Open your GitHub repository: https://github.com/wisdomdigitalhub/school-x
2. Upload/replace the files and folders from this package at the repository root.
3. Keep the folder structure exactly as shown.
4. Commit the changes to the branch used by GitHub Pages.
5. Wait for GitHub Pages to publish, then open:
   https://wisdomdigitalhub.github.io/school-x/

## What is improved
- Login checks the verified user's school directory.
- A user with one school goes directly to that school.
- A user with multiple schools goes to My Workspaces.
- A user with no schools can create their first workspace.
- School creation opens the new school directly.
- Selected school ID/name are kept in sessionStorage and query strings.
- School overview navigation is connected to existing pages.
- Not-yet-built modules are clearly marked as inactive instead of showing fake working forms.

## Required live tests
1. Sign in with an existing verified account. It must not force school creation.
2. Confirm all existing schools appear under My Workspaces.
3. Open each school and verify the school ID in the URL.
4. Open School Setup and Students; confirm the selected school remains selected.
5. Create a test workspace only if you intentionally want an additional school.
6. Test sign out and sign in again.

## Backend work still required
The currently inspected frontend refers to class/course/teacher/enrolment endpoints that
were not present in the uploaded Worker source summary. Teacher, attendance, timetable,
exams, grading, results, fees, payments, finance, parents, admissions, library, transport
and inventory modules need secure Worker routes, data models and role checks before
their forms can honestly be marked operational.
