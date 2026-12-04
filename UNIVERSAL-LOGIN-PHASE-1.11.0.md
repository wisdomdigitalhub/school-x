# SCHOOL X Universal Login — Phase 1.11.0

This package adds a universal sign-in screen that accepts either:
- Email address + password (Firebase email/password sign-in)
- School-issued ID + password (Cloudflare Worker resolves the private School ID index, verifies the password with Firebase Identity Toolkit, and returns a Firebase custom token)

## Files changed
- `login.html` — accepts email or School ID
- `assets/js/firebase.js` — exports `signInWithCustomToken`
- `SCHOOL-X-Worker-v1.10.0.js` — version updated to 1.11.0 and adds `POST /api/auth/school-id-login`
- `API-DOCUMENTATION.md` — documents the new endpoint and required index schema

## Required Cloudflare Worker deployment
Deploy the updated `SCHOOL-X-Worker-v1.10.0.js` source to the existing `school-x-api` Worker. Keep existing secrets configured:
- `FIREBASE_SERVICE_ACCOUNT_JSON`
- `FIREBASE_WEB_API_KEY`
- Existing Cloudinary secrets (leave unchanged)

Do not paste secret values into the website or GitHub files.

## Private School ID index schema

The endpoint expects one Firestore document per issued School ID:

Collection/document:
`schoolLoginIds/{NORMALIZED_SCHOOL_ID}`

Example fields:
```json
{
  "uid": "Firebase Auth UID",
  "email": "the-same-user-email@example.com",
  "schoolId": "existing-school-document-id",
  "status": "active"
}
```

Rules:
- Normalize the document ID to uppercase and remove spaces.
- School IDs must be 4–40 characters and contain only letters, numbers, `_` or `-`.
- `uid` must be the exact Firebase Auth UID for the account.
- `email` must be the same email registered to that Firebase Auth UID.
- `schoolId` must identify an existing active `schools/{schoolId}` document.
- The user must have an active `schools/{schoolId}/members/{uid}` document.
- Keep `schoolLoginIds` inaccessible to browser clients in Firestore Security Rules. Only the trusted Worker/service account should access it.
- Do not let users create or edit their own School ID mapping.

This package deliberately does not invent mappings or issue IDs for existing users. Until trusted account-provisioning code creates these mapping documents, existing email sign-in continues to work and School ID sign-in will correctly reject unmapped IDs.

## Important implementation boundary

This is the universal-login foundation, not the complete teacher/parent/student account-provisioning release. The supplied v1.10.0 source does not yet contain the full workflows for:
- Admin-created Firebase Auth accounts for teachers, parents and students
- Generating and securely delivering temporary passwords
- Enforcing a first-login password change in both UI and backend
- Administrator-assisted password reset
- Parent-to-child and student-to-school identity linking
- A fully assignment-filtered teacher portal

The existing Worker directory also needs the user directory record `users/{uid}/schoolMemberships/{schoolId}` in addition to the school member record. The login page routes student and parent roles to their existing portal pages, teachers to the dashboard, and school administrators to the school dashboard. These destinations do not imply that all portal APIs are complete.

## Deployment sequence
1. Deploy the Worker source to Cloudflare as the existing `school-x-api` Worker.
2. Confirm `https://school-x-api.wisdomebubedaniel2009.workers.dev/health` reports version `1.11.0`.
3. Upload the updated project files to the existing GitHub repository, preserving the folder structure.
4. Wait for GitHub Pages to publish, then test email login first.
5. Test School ID login only after a valid private `schoolLoginIds/{ID}` mapping and both membership documents have been created by trusted server-side provisioning.

Do not delete the old Worker or change the Cloudflare secrets.
