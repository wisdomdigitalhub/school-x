# SCHOOL X API Documentation

Base URL: `https://school-x-api.wisdomebubedaniel2009.workers.dev`

All protected routes require `Authorization: Bearer <Firebase ID token>`. The Worker checks the Firebase identity and email verification. Requests with JSON bodies must use `Content-Type: application/json`. CORS is restricted in the supplied source to `https://wisdomdigitalhub.github.io`.

## Existing routes confirmed in supplied Worker source

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/` | Public | Service metadata |
| GET | `/health` | Public | Health/version response |
| GET | `/api/schools` | Verified user | User's active school memberships |
| POST | `/api/schools/create` | Verified user | Create workspace and owner membership |
| GET | `/api/schools/setup?schoolId={id}` | School owner/admin | Read school setup |
| POST | `/api/schools/setup` | School owner/admin | Save school setup |
| GET | `/api/students?schoolId={id}` | Member roles in student helper | List students |
| POST | `/api/students` | Owner/admin/registrar | Register student |
| GET, POST | `/api/classes` | Academic read/write roles | List/create classes |
| GET, POST | `/api/courses` | Academic read/write roles | List/create courses |
| GET, POST | `/api/teachers` | Academic read/write roles | List/create teacher records |
| GET, POST | `/api/course-enrolments` | Academic read/write roles | List/create enrolments |
| GET, POST | `/api/course-teacher-assignments` | Academic read/write roles | List/create teacher assignments |
| POST | `/api/setup/firestore-check` | Verified user | Authenticated Firestore connectivity check |

The source uses school-scoped Firestore paths under `schools/{schoolId}/...` and verifies the current user's membership document before school operations. See the Worker source for exact validation and response behavior.

## Added routes in proposed Worker 1.8.0

### GET `/api/modules/{module}?schoolId={schoolId}`

Returns records from an allowlisted collection for the selected school.

Example response:
```json
{
  "success": true,
  "module": "attendance",
  "schoolId": "school-id",
  "count": 0,
  "records": [],
  "nextPageToken": null
}
```

### POST `/api/modules/{module}`

Request body:
```json
{
  "schoolId": "school-id",
  "data": {
    "recordDate": "2026-12-03",
    "className": "JSS 1",
    "studentName": "Test Student",
    "status": "present"
  }
}
```

Success response:
```json
{
  "success": true,
  "message": "Record created.",
  "record": {
    "id": "generated-id",
    "schoolId": "school-id",
    "createdByUid": "authenticated-uid",
    "createdAt": "timestamp",
    "updatedAt": "timestamp"
  }
}
```

The server rejects fields not listed for the selected module, validates required fields, and uses module-specific role allowlists. The module endpoint supports create/list only; it is not a general arbitrary Firestore proxy.

### Module-to-collection map

| Module key | Firestore subcollection |
|---|---|
| admissions | `admissions` |
| attendance | `attendance` |
| timetable | `timetable` |
| examinations | `examinations` |
| grading | `gradingRules` |
| results | `results` |
| report-cards | `reportCards` |
| promotion | `promotions` |
| graduation | `graduations` |
| fees | `feeStructures` |
| payments | `payments` |
| expenses | `expenses` |
| financial-reports | `financialReports` |
| parents | `parents` |
| announcements | `announcements` |
| library | `libraryItems` |
| transport | `transport` |
| inventory | `inventory` |
| staff-attendance | `staffAttendance` |
| staff | `staff` |
| school-reports | `schoolReports` |
| school-settings | `schoolSettings` |

## Error behavior

Common status codes:
- `200` — successful read
- `201` — record created
- `400` — invalid input, missing school ID, or unsupported field
- `401` — missing/invalid/unverified authentication
- `403` — school membership or role denied
- `404` — unknown route/module or missing school
- `500` — generic server-side failure

The Worker should not return private service-account details. Internal errors are logged server-side; callers receive generic failure messages for unexpected errors.

## Important scope limitations

- A payment record is created with `verificationStatus: pending`. The API rejects attempts to submit another verification status. A payment record is an administrative record only; it is not proof of settlement or verified receipt of funds.
- Payment gateway callbacks, reconciliation, refunds and webhook signature validation are not implemented by the added module endpoint.
- Edit, delete, bulk import/export, approval, scheduling and audit-history APIs are not implemented by the generic module endpoint.
- Parent/student portal routes are not implemented. The UI intentionally displays a disabled state.
- Financial reports are report-register records only; the endpoint does not calculate verified balances from underlying transactions.
- The generic endpoint does not replace specialized validation for every school policy or education system.

## Worker 1.10.0 — teacher identity and assignment scope

- Teacher directory email is required and must be a valid unique active email address within the school.
- Teacher login identity is matched using the verified Firebase account email. A browser-provided teacher ID is not accepted as proof of identity.
- Teacher academic list responses are scoped to the teacher's active assignments.
- Teacher student roster reads are restricted to assigned classes.
- Generic module endpoints currently return `403 TEACHER_SCOPE_RESTRICTED` for teacher-role accounts until module-specific assignment filtering is implemented. This is intentional and prevents school-wide data exposure.
- Assignment names and class/course labels are taken from saved teacher/course/class records by the Worker.
- Worker health reports version `1.10.0` and `teacherEmailIdentityScope: available`.


## Universal login — Worker 1.11.0

### POST `/api/auth/school-id-login` — Public credential exchange

Request:
```json
{
  "identifier": "SCHOOL-AB12",
  "password": "user-entered-password"
}
```

The Worker:
1. Normalizes the School ID (uppercase, removes spaces).
2. Reads the private `schoolLoginIds/{NORMALIZED_SCHOOL_ID}` index.
3. Confirms the mapped school is active and the mapped user has an active school membership.
4. Verifies the password with Firebase Identity Toolkit using the mapped email.
5. Requires the Firebase account to be email-verified and the returned Firebase UID to match the index.
6. Issues a short-lived Firebase custom token for the same UID.

Success:
```json
{
  "success": true,
  "customToken": "short-lived-firebase-custom-token"
}
```

The browser exchanges this token using Firebase `signInWithCustomToken`. The School ID index must never be readable or writable by browser clients.

Required private index:
`schoolLoginIds/{NORMALIZED_SCHOOL_ID}` with fields `uid`, `email`, `schoolId`, and `status: "active"`.

**Provisioning limitation:** Worker 1.11.0 adds the sign-in endpoint but does not yet create the index or provision teacher, parent, or student Firebase Auth accounts. Those account-provisioning and first-login password-change workflows remain a separate required implementation phase.
