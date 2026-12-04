# SCHOOL X — Phase 1 foundation update (Worker 1.10.0)

This update builds on the supplied project ZIP and the live-confirmed Cloudinary signed-upload flow. It does not change the Firebase project, Firebase rules, Worker secrets, Cloudinary account, or school data.

## Included

1. **Verified teacher identity mapping:** a teacher profile must have a valid, unique active email address. A signed-in teacher is matched by the email returned by Firebase Identity verification; the browser cannot submit a teacher ID to claim another teacher's records.
2. **Assignment-scoped academic lists:** a teacher sees only their own teacher profile, active course assignments, the courses in those assignments, the assigned classes, and enrolment rows for those assigned courses.
3. **Assigned-class student roster scope:** the existing student list/read API now filters teacher access to classes linked to that teacher's active course assignments. A teacher cannot request a student in an unrelated class through the single-student read route.
4. **Server-owned assignment labels:** when an administrator creates an assignment, the Worker obtains the teacher name/email and course/class names from the saved school records instead of trusting those labels from the browser.
5. **Class consistency validation:** course enrolments and teacher assignments must use the class attached to the selected course. Student enrolment is also checked against the student's saved class where that class is present.
6. **Safer generic module boundary:** teachers are temporarily blocked from the generic module list/create endpoints because those endpoints do not yet filter attendance, results, exams, announcements, and other records by assignment. This prevents a teacher from seeing school-wide records while assignment-scoped module APIs are being built.
7. **Principal/headteacher academic read access:** these roles are included in the academic read allowlist; write permissions remain separately controlled.
8. Teacher creation form now requires first name, last name, and email.

## Important existing-data note

Teacher profiles created before this update may not have an email address. Those profiles will not automatically map to a teacher login. The current API has no teacher-profile edit endpoint yet, so do not delete old teacher records. A later staff-management update will add safe profile editing and account-linking/review tools.

## Not yet implemented

- Parent and student account registration/linking and self-only portal APIs.
- Teacher invitation/onboarding, password setup, account deactivation and profile editing.
- Assignment-scoped teacher workflows for attendance, timetable, homework, exams, grading, results, report cards, library, discipline and other modules. Until those APIs exist, generic module access is blocked for teacher-role users by design.
- Full create/read/update/archive workflows for all modules.
- Per-class fee schedules, student fee ledgers, partial payments, discounts, receipts and payment verification.
- Report-card generation, subject-teacher signature snapshots, class-teacher signature and official school signatory snapshots.
- Platform Admin subscription management, payment review, billing and grace-period enforcement.

## Deployment

1. Keep the existing Worker secrets and bindings unchanged.
2. Open the existing `school-x-api` Worker in Cloudflare Dashboard.
3. Replace the Worker code with `SCHOOL-X-Worker-v1.10.0.js` from this release package and deploy.
4. Open `https://school-x-api.wisdomebubedaniel2009.workers.dev/health` and confirm `version` is `1.10.0`, `cloudinarySignedUploads` is `available`, and `teacherEmailIdentityScope` is `available`.
5. Upload the updated website files from the `school-x-main` folder to the existing GitHub repository and allow GitHub Pages to publish.
6. Test with a school administrator first. Create a teacher profile with the teacher's exact verified sign-in email, assign that teacher a course, then sign in as that teacher and verify the teacher sees only the assigned classes, courses, enrolments and student roster.

Do not test teacher restrictions using the school owner's account; the owner has broader permissions by design.

## Validation performed on this package

- Worker JavaScript syntax check passed.
- The release preserves the existing API routes and Cloudinary upload functions from the supplied Worker source.
- Static code review confirms the teacher scope is derived from the verified account email and saved school assignment records.
- Live Firebase/Firestore integration was not run from this build environment. Deploy and test using the checklist above before treating this version as production verified.


## Universal login foundation — 1.11.0

- Login page accepts email address or school-issued ID.
- Added protected-by-password School ID credential exchange through the Cloudflare Worker and Firebase Identity Toolkit.
- Added short-lived Firebase custom-token exchange for School ID sign-in.
- School ID lookup uses a private Firestore index and verifies active school + active membership before authenticating.
- This release does not yet provision staff/parent/student accounts, generate temporary passwords, enforce first-login password changes, or implement admin-assisted resets. See `UNIVERSAL-LOGIN-PHASE-1.11.0.md`.
