# SCHOOL X — Existing Project Continuation

SCHOOL X is a multi-tenant school-management SaaS/PWA for primary and secondary schools, higher institutions, and vocational/training institutions. This package continues the supplied project; it does not replace the Firebase project or GitHub Pages repository.

## Current package status

This is an integration-development build, **not a claim that every requested module is production-complete**.

- Existing Firebase project: `school-x-7177b`
- Existing GitHub Pages site: https://wisdomdigitalhub.github.io/school-x/
- Existing Worker URL: https://school-x-api.wisdomebubedaniel2009.workers.dev/
- Live Worker version checked on 2026-12-03: `1.7.0`
- Worker source included in this package: `1.8.0` (not deployed)
- Firestore client rules are expected to remain deny-all; protected data access is routed through the Worker.
- No Firebase service-account JSON, private key, or Cloudflare secret value is included.

## Folder structure

- `*.html` — account, workspace, school and module pages
- `assets/css/app.css` — shared responsive styling
- `assets/js/firebase-config.js` — public Firebase web configuration
- `assets/js/firebase.js` — Firebase Authentication initialization
- `assets/js/api.js` — authenticated Worker request helper
- `assets/js/school-context.js` — selected school session/query context
- `assets/js/app-shell.js` — shared header, sign-out and verified-session helper
- `assets/js/module-page.js` — shared create/list module interface
- `assets/icons/` — PWA icons
- `manifest.json`, `service-worker.js`, `offline.html` — PWA support
- `worker/worker.js` — complete source provided for the proposed Worker 1.8.0 update

## Frontend and authentication

The frontend uses browser ES modules and Firebase Authentication 10.14.1 from Google's hosted CDN. The Firebase web configuration is public client configuration; it is not a service-account credential. The Worker receives the Firebase ID token in an Authorization Bearer header and verifies the account and email-verification state using Firebase Identity Toolkit.

The workspace flow is:

1. Register or sign in.
2. Verify the email address.
3. Load `/api/schools` for the authenticated user.
4. Create a workspace if none exists, or select an existing workspace.
5. Store the selected school in `sessionStorage` using `schoolXSelectedSchoolId` and `schoolXSelectedSchoolName`.
6. Open the school dashboard and pass the school context in the URL when appropriate.

The Worker must independently verify membership for every protected school request. URL and session values are context hints, not authorization.

## Worker configuration

The included `worker/worker.js` is based on the source supplied in this conversation. It preserves the existing Worker code and adds a generic, allowlisted create/list endpoint for the listed management modules.

Required existing Cloudflare secrets (already reported configured; do not expose their values):
- `FIREBASE_SERVICE_ACCOUNT_JSON`
- `FIREBASE_WEB_API_KEY`

Do not paste secrets into source code or commit them to GitHub. Keep the existing secret names. The source expects the Firebase project `school-x-7177b`.

### Worker deployment warning

The live health endpoint reported version 1.7.0 during this review. The included 1.8.0 source has **not** been deployed. Do not overwrite the live Worker until you have reviewed the complete source and deployed it through the Cloudflare Dashboard. After deployment, check `/health` and verify the version reports 1.8.0.

## API endpoints

Existing routes found in the supplied Worker source:
- `GET /health`
- `GET /`
- `GET /api/schools`
- `POST /api/schools/create`
- `GET /api/schools/setup?schoolId=...`
- `POST /api/schools/setup`
- `GET /api/students?schoolId=...`
- `POST /api/students`
- `GET|POST /api/classes`
- `GET|POST /api/courses`
- `GET|POST /api/teachers`
- `GET|POST /api/course-enrolments`
- `GET|POST /api/course-teacher-assignments`
- `POST /api/setup/firestore-check`

Added in included Worker source 1.8.0:
- `GET /api/modules/{module}?schoolId=...`
- `POST /api/modules/{module}` with `{ "schoolId": "...", "data": { ... } }`

Supported module keys: `admissions`, `attendance`, `timetable`, `examinations`, `grading`, `results`, `report-cards`, `promotion`, `graduation`, `fees`, `payments`, `expenses`, `financial-reports`, `parents`, `announcements`, `library`, `transport`, `inventory`, `staff-attendance`, `staff`, `school-reports`, `school-settings`.

The added module endpoint is deliberately limited to creating and listing records with per-module field allowlists and role allowlists. Its create operations also write minimal audit entries. It does not yet implement edit/delete, approvals, complex relationships, payment gateway verification, report calculations, parent/student self-service, or full audit-history workflows. A saved payment record is not proof that money was received.

## Deployment to GitHub Pages (browser-only)

1. Open https://github.com/wisdomdigitalhub/school-x
2. Open the repository's active Pages branch/root.
3. Upload the contents of this folder while preserving the directory structure.
4. Commit the changes.
5. Wait for GitHub Pages to publish.
6. Open https://wisdomdigitalhub.github.io/school-x/
7. Sign in with a verified test account and test the workflows listed in `TEST-REPORT.md`.

No Node.js, npm, terminal or local build step is required for this static frontend.

## PWA and offline behavior

The service worker caches only selected static assets and the offline fallback. It explicitly does not cache API requests. It does not make authenticated school records available offline. Installability depends on browser/platform support and successful HTTPS deployment.

## External configuration and remaining work

See `DEPLOYMENT-GUIDE.md`, `API-DOCUMENTATION.md`, and `TEST-REPORT.md`. The parent and student portal pages are intentionally disabled until secure account-to-student/guardian linking and self-only backend read routes exist. Advanced module workflows and live end-to-end tests remain outstanding.
