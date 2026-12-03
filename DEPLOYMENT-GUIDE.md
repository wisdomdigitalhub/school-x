# SCHOOL X Deployment Guide

## A. Upload the frontend (GitHub Pages)

1. Extract the ZIP on your computer.
2. Open the existing repository: https://github.com/wisdomdigitalhub/school-x
3. Use **Add file → Upload files** in the GitHub website.
4. Upload the contents of the `school-x-main` folder, not the enclosing ZIP.
5. Preserve `assets/`, `worker/`, and all root-level HTML/PWA files.
6. Commit to the branch and folder configured for GitHub Pages.
7. Wait for deployment and open https://wisdomdigitalhub.github.io/school-x/.

Do not delete unrelated repository files unless you have confirmed they are obsolete.

## B. Review and deploy the Worker update

**Important:** Live health check returned version 1.7.0. The included `worker/worker.js` reports version 1.8.0 and has not been deployed.

1. Open Cloudflare Dashboard.
2. Select Workers & Pages.
3. Open the existing Worker named `school-x-api`.
4. Open its code editor.
5. Before replacing anything, save a backup of the current deployed source in a private/offline location.
6. Review the included `worker/worker.js`.
7. Confirm the existing secrets remain configured with the exact names:
   - `FIREBASE_SERVICE_ACCOUNT_JSON`
   - `FIREBASE_WEB_API_KEY`
8. Replace the Worker editor contents with the complete included `worker/worker.js`.
9. Deploy the existing Worker (do not create a second Worker).
10. Open `https://school-x-api.wisdomebubedaniel2009.workers.dev/health`.
11. Confirm `success:true`, `status:"healthy"`, and `version:"1.8.0"`.
12. If health fails, use Cloudflare's previous deployment/rollback control and restore the saved backup.

Do not share or paste secret values. Do not change Firestore rules to make requests succeed.

## C. Live smoke tests after deployment

- Visit `/health` and check version.
- Open the frontend and sign in using a verified test account.
- Confirm `/api/schools` loads the user's existing workspace list.
- Open a school and verify the school ID stays consistent across pages.
- Test existing student/class/course flows using test records.
- Test one authorized module GET and POST with a non-sensitive test record.
- Confirm an unauthorized/no-token request is rejected.
- Confirm a user who is not a member of the selected school is denied.

Do not use real student, parent or financial data for initial testing.

## D. Rollback

If a deployment breaks workspace, school setup, or student operations, immediately restore the previous Worker deployment in Cloudflare. Keep the previous frontend ZIP and GitHub commit available for rollback.

## E. Configuration still requiring review

- Confirm Cloudflare secret names and values remain valid without exposing them.
- Confirm the Pages branch and publish directory.
- Confirm production CORS origin is exactly `https://wisdomdigitalhub.github.io`.
- Configure any payment provider only when credentials and server-side verification are available.
- Configure an approved image/document storage service before enabling personal photo uploads.
