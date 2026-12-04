# SCHOOL X API Documentation — v1.12.0

Base URL: `https://school-x-api.wisdomebubedaniel2009.workers.dev`

Protected endpoints require `Authorization: Bearer <Firebase ID token>`. The Worker verifies the Firebase identity and active school membership. The browser must never be trusted to establish its own role or school access.

## Existing endpoints
| Method | Route | Purpose |
|---|---|---|
| GET | `/health` | Public health/version response |
| GET | `/api/schools` | List active school memberships |
| POST | `/api/schools/create` | Create school workspace |
| GET/POST | `/api/schools/setup` | Read/save school setup |
| GET/POST | `/api/students` | Read/register school students |
| GET/POST | `/api/classes` | List/create classes |
| GET/POST | `/api/courses` | List/create courses |
| GET/POST | `/api/teachers` | List/create teacher directory records |
| GET/POST | `/api/course-enrolments` | List/create enrolments |
| GET/POST | `/api/course-teacher-assignments` | List/create teacher assignments |
| POST | `/api/auth/school-id-login` | Exchange School ID + password for Firebase custom token |

## Generic school-scoped module endpoint
`GET /api/modules/{module}?schoolId={schoolId}`  
`POST /api/modules/{module}`

POST body:
```json
{
  "schoolId": "school-document-id",
  "data": {
    "name": "Example record"
  }
}
```

The Worker validates module key, field allowlist, required fields, school status, active membership and module-specific role allowlist. New records include creator and timestamps and create an audit log record.

Supported module keys:
`admissions`, `attendance`, `timetable`, `examinations`, `grading`, `results`, `report-cards`, `promotion`, `graduation`, `fees`, `payments`, `expenses`, `financial-reports`, `parents`, `announcements`, `library`, `transport`, `inventory`, `staff-attendance`, `staff`, `school-reports`, `school-settings`, `schemes-of-work`, `lesson-plans`, `cbt-examinations`, `gate-management`, `staff-leave`, `payroll`, `website-builder`.

The generic module endpoint currently supports create/list only. It is not a general Firestore proxy and it does not implement edit/delete, payment verification, parent billing, CBT delivery, payroll calculations or portal-specific reads.

## School ID login
`POST /api/auth/school-id-login`

```json
{
  "identifier": "SCHOOL-AB12",
  "password": "user-entered-password"
}
```

The Worker resolves `schoolLoginIds/{NORMALIZED_SCHOOL_ID}` from the private Firestore index, verifies the Firebase password, checks the school and active membership, and returns a Firebase custom token.

The private index must be created only by trusted server-side account provisioning:
`schoolLoginIds/{NORMALIZED_SCHOOL_ID}` with `uid`, `email`, `schoolId`, `status:"active"`.

Never make `schoolLoginIds` readable/writable by browser clients.

## Role scope
The Worker has module-specific read/write role allowlists. Teachers are blocked from generic module lists where assignment-scoped filtering is not implemented. This is intentional: do not remove this restriction until assignment-specific APIs are available.

## Current implementation limitations
- No Firebase Auth account provisioning for teachers, parents or students.
- No secure activation email provider/workflow or temporary-password enforcement.
- No guardian-to-child or student identity mapping APIs.
- No fee assignment, parent statements, receipt upload, verification, multi-fee allocation or reconciliation endpoints.
- Payment records are administrative submissions only; `verificationStatus` is forced to `pending`.
- No report-card publishing or immutable signature snapshots.
- No CBT session/answer/marking APIs.
- No complete approval/update/delete APIs for generic modules.

See `MASTER-SCHOOL-X-SPECIFICATION.md` for the full product requirements and release status.
