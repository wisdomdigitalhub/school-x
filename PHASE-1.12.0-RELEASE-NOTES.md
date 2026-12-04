# SCHOOL X Phase 1.12.0 — Development Build

## Summary
This build is based on the latest uploaded `school-x-main (6).zip`. It retains the existing project structure and Firebase/Cloudflare configuration, updates the Worker API version to 1.12.0, improves the shared module form renderer, adds additional school operations record modules, and documents the confirmed product requirements and implementation gaps.

## Added pages
- `schemes-of-work.html`
- `lesson-plans.html`
- `cbt-examinations.html`
- `gate-management.html`
- `staff-leave.html`
- `payroll.html`
- `website-builder.html`

These pages use authenticated, school-scoped record creation/listing. They are registers/foundations, not complete approval, calculation, publishing or delivery engines.

## Updated areas
- Fee structure form now includes academic year, term, target scope, selected student IDs, due date and late fee fields.
- Payment record form includes academic year, term, selected fee IDs, payment method and receipt reference fields.
- Shared module forms support dropdowns, numeric/date/email/phone inputs and multiline fields.
- Worker module definitions and role allowlists include the added modules.
- Worker API version is 1.12.0.
- School dashboard navigation links to the added pages.
- Added `MASTER-SCHOOL-X-SPECIFICATION.md` documenting confirmed requirements and honest implementation status.

## Important limitations
The release does NOT yet complete:
- Teacher/parent/student Firebase account provisioning and credential email delivery.
- Secure first-login password replacement or admin-assisted account reset.
- Parent-child account linking and parent/student self-service APIs.
- Fine-grained page/action permission assignment.
- Actual fee assignment to students and parent fee statements.
- Receipt file upload, receipt verification/rejection, multi-fee allocation, balances, official receipts and paid-student reports.
- CBT exam delivery, candidate sessions and automatic marking.
- Report-card calculations, signature capture, approval, PDF rendering and immutable snapshots.
- Full payroll calculations, salary payments, leave approval, gate notifications or public website publishing.

Do not treat a record creation form as a completed business workflow. See the master specification and test report.
