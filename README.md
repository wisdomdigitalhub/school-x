# SCHOOL X

SCHOOL X is a multi-school SaaS school management platform. This source package is a development build based on the latest project ZIP supplied by the product owner.

## Start here
- `MASTER-SCHOOL-X-SPECIFICATION.md` — confirmed product requirements and implementation status.
- `PHASE-1.12.0-RELEASE-NOTES.md` — changes in this build.
- `API-DOCUMENTATION.md` — current Worker endpoints and limitations.
- `DEPLOYMENT-GUIDE.md` — browser-based GitHub Pages and Cloudflare deployment steps.
- `TEST-REPORT.md` — checks performed and checks still required.

## Current infrastructure
- Frontend: HTML, CSS and JavaScript on GitHub Pages.
- Authentication/database API: Firebase Authentication + Firestore through Cloudflare Worker.
- Worker: `SCHOOL-X-Worker-v1.12.0.js`.
- Media: Cloudinary integration retained from the source project.
- Firebase project: `school-x-7177b`.

## Important
A page or record form does not mean its full workflow is complete. This build adds module foundations, but account provisioning, parent/student portals, fee allocation and receipt verification, CBT delivery, report-card publishing and other advanced workflows remain under development. Read the master specification before deployment.
