# SCHOOL X Deployment Guide — v1.12.0

## Before uploading
1. Keep a backup of the currently deployed GitHub repository and Cloudflare Worker.
2. Extract the ZIP.
3. Upload the **contents** of the `school-x-main` folder to the existing GitHub Pages repository, preserving `assets/` and all root-level files.
4. Do not delete existing data or Firestore collections.
5. Do not upload secrets or service-account JSON files.

## Frontend (GitHub Pages)
Repository: `https://github.com/wisdomdigitalhub/school-x`  
Live site: `https://wisdomdigitalhub.github.io/school-x/`

Use GitHub's browser interface: Add file → Upload files. Commit the extracted folder contents to the configured Pages branch/path.

## Cloudflare Worker
Worker name: `school-x-api`  
Worker source in this package: `SCHOOL-X-Worker-v1.12.0.js`

1. Open Cloudflare Dashboard → Workers & Pages → `school-x-api`.
2. Save a private backup of the currently deployed source.
3. Review the included Worker source.
4. Preserve existing secrets and bindings exactly as configured. Expected secret names include `FIREBASE_SERVICE_ACCOUNT_JSON` and `FIREBASE_WEB_API_KEY`. Do not paste secret values into chat, GitHub or frontend code.
5. Replace the existing Worker code with `SCHOOL-X-Worker-v1.12.0.js` and deploy.
6. Open `https://school-x-api.wisdomebubedaniel2009.workers.dev/health`.
7. Confirm the response reports `success:true`, `status:"healthy"` and `version:"1.12.0"`.

If the health check fails, roll back to the saved Worker version.

## Smoke tests
Use test accounts and non-sensitive test records only:
- Email login.
- School ID login only after the private School ID mapping and membership records are provisioned.
- Workspace directory and school setup.
- Student, class, course and teacher directory create/list operations.
- Each new module create/list operation with a non-sensitive record.
- Verify a user outside a school receives an authorization error.
- Verify teacher access remains restricted where assignment-specific APIs are not implemented.

## Critical production warning
This is a development foundation, not production acceptance. Parent/student portals, automated account creation/email delivery, fee billing and receipt verification, financial allocation, report-card publication, CBT delivery, payroll calculations and custom permissions are not complete. Do not use it as the sole system of record for live school operations until those workflows are implemented and tested.

## Infrastructure constraints
- Firebase project: `school-x-7177b`
- Firebase region: `africa-south1`
- Cloudflare Worker: `school-x-api`
- GitHub Pages frontend
- Cloudinary for approved media uploads
- No Firebase Storage, Node.js, npm or terminal deployment steps are required by this guide.
