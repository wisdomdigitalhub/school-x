# SCHOOL X — Master Requirements & Implementation Specification

Version: 1.12.0 development baseline  
Source project: `school-x-main (6).zip`  
Platform: multi-school SaaS school management system

This document records the requirements explicitly agreed with the product owner. It separates confirmed product requirements from the functionality currently implemented in this source package. A requirement is not considered complete merely because a navigation link or form exists.

## 1. Product principles

- One SCHOOL X account can be associated with multiple schools, with separate membership and tenant boundaries.
- Every school owns and controls its own school records, academic calendar, fees, fee assignments, branding and workflows.
- Server-side authorization is mandatory. A browser-supplied `schoolId`, role, student ID or teacher ID is never sufficient proof of permission.
- Each user sees only the pages and records permitted by their role and assigned responsibilities.
- Preserve historical financial and academic records. Prefer archive/suspension/withdrawal states over destructive deletion.
- Mobile, tablet and desktop use are required.
- Firebase Spark, GitHub Pages, Cloudflare Workers and Cloudinary remain the current infrastructure constraints. Do not introduce Firebase Storage, Node.js, npm or terminal deployment requirements.

## 2. School registration and setup

Confirmed:
- A school owner may register a school, and the SCHOOL X Platform Admin may also create a school.
- A school can have an owner and multiple appointed administrators.
- School owners/admins can assign staff responsibilities and restrict access to specific pages/actions.
- Schools configure branding: name, logo, motto, address, contacts and colours.
- Schools configure academic years, terms, calendars and school-specific settings.
- Authorized school administrators can suspend access and manage student disciplinary outcomes, suspension, expulsion, transfer and graduation while retaining history.

Implementation note: fine-grained custom permission assignment and Platform Admin school provisioning need dedicated APIs and UI; generic module records do not implement them.

## 3. Identity, login and account provisioning

Confirmed:
- One universal login accepts email address or globally unique school-issued ID plus password.
- The backend identifies the school and active membership; there is no mandatory school-selection step before authentication.
- School-issued IDs must be globally unique across SCHOOL X.
- Schools create teacher, parent and student accounts.
- Student creation should automatically create or link the parent/guardian account.
- Existing parents are linked to additional children rather than duplicated.
- A parent account can access multiple children and can have memberships in multiple schools, with each school's data kept separate.
- Mother and father/guardians can have independent accounts and controlled child-specific permissions.
- Login details are different for each person and should be delivered to their respective verified email addresses where available.
- Preferred activation is a secure, expiring activation link plus a temporary password; users must replace temporary credentials at first login.
- Parents without email can use a verified alternative contact and administrator-assisted activation.
- Password recovery supports self-service email recovery and administrator-assisted reset.
- Parent and student accounts have limited, role-appropriate access.

Security requirements:
- Never store or email permanent passwords in plaintext.
- School ID lookup index is private and writable only by trusted server code.
- Account creation, linking, activation, reset and deactivation must be audited.
- Parent-child relationships must be verified and revocable.
- A parent can only access children explicitly linked and authorized.
- A student can only access their own records.

Implementation note: v1.12.0 retains email and School ID login foundations, but does not yet provision Firebase Auth accounts, send activation emails, enforce first-login password replacement, or implement guardian/student identity linking. Do not use School ID login for new users until trusted provisioning creates the private index and memberships.

## 4. Students and parents

Confirmed:
- Student records collect necessary identity, admission, class, contact, guardian, previous-school and emergency information.
- Multiple authorized guardians may be linked to a student.
- Parents can update their contact information and request corrections to student records.
- Schools can promote, transfer, suspend, expel, withdraw and graduate students, retaining the audit trail.
- Parent portal should expose each linked child's permitted attendance, fees, payment history, homework, announcements, results and report cards.
- Student portal should expose the student's own timetable, attendance, assignments, submissions, results and announcements.

## 5. Teachers and staff

Confirmed:
- Schools create staff records and should deliver individual account activation credentials by email.
- Teachers may teach multiple classes and subjects.
- Assignable responsibilities include class teacher, subject teacher, examination officer, head of department, principal/headteacher and other school-defined functions.
- Teachers only access assigned classes, subjects, students and work.
- School administrators can deactivate staff accounts without deleting historical records.
- Staff management includes attendance, employment records, leave and payroll.

## 6. Classes, subjects and timetable

Confirmed:
- Schools may create classes, arms and subjects.
- Subjects are assigned to classes and teachers.
- Timetables use assigned teachers, subjects, rooms and periods.
- Teacher and student timetable views are personalized.
- Timetable conflicts must be detected.

## 7. Attendance

Confirmed:
- Teachers, class teachers and authorized administrators can record student attendance.
- Attendance can support daily, morning/afternoon and lesson-level sessions.
- Parents are notified when a linked student is marked absent.
- Schools can produce monthly and term attendance reports.
- Staff attendance is a separate workflow.

## 8. Homework, lesson planning and examinations

Confirmed:
- Teachers create homework and assignments for assigned classes.
- Students/parents can view tasks, instructions and deadlines.
- Students submit work online; teachers assess submissions.
- A teacher may accept paper submissions where configured.
- Schools configure assessment components such as continuous assessment, practicals, projects and examinations.
- Teachers enter scores only for assigned classes and subjects.
- Results require authorized school-administrator approval before publication.
- Include schemes of work, lesson plans and lesson notes.
- Include a CBT system with question banks, timing, objective auto-marking and controlled publication.

Implementation note: v1.12.0 adds school-scoped record modules for schemes of work, lesson plans and a CBT examination bank. It does not yet implement a live CBT sitting engine, automatic marking, submission engine or result approval.

## 9. Results and report cards

Confirmed:
- Results calculate totals, grades, averages and positions using school-configured rules.
- Report cards include school logo/name/address, student/class/session/term details, tabular subject results, grades, comments and signature areas.
- Each subject teacher's actual signature should appear where applicable.
- Class teacher and principal/headteacher signatures are included.
- Schools customize grading systems and report card layouts.
- Parents can download PDF report cards.
- Published report cards preserve a snapshot of scores, comments and signatures.

Implementation note: report-card record forms exist, but complete calculation, approval, PDF rendering, signature capture and immutable publication snapshots remain pending.

## 10. School fees and payment operations

Confirmed:
- Schools set their own fee structures by class and academic term.
- Fee categories include tuition, examination, registration, development levy, sports, uniform, transport, feeding, laboratory and school-defined categories.
- A fee may apply to all students or selected students.
- Fee records include academic year, term, class, amount, currency, due date and optional late fee/discount rules.
- Parents see only the fees assigned to each linked child.
- Parents select the fee(s) they are paying and may make full or partial payments.
- One payment may cover multiple fees; verified amounts must be allocated separately to each fee.
- Support bank transfer, cash, POS, online and other configured payment methods.
- School staff can record direct/in-person payments.
- Receipt submissions remain pending until an authorized bursar or administrator verifies them.
- Accepted payments produce official receipts.
- Rejected receipts retain reasons and history.
- Authorized reversal of an accepted payment requires a reason and audit record.
- Termly registers show fully paid students, partial payments, unpaid students, outstanding balances, pending/rejected submissions and each individual fee's payment status.
- Schools set fee-specific deadlines, late-payment rules, discounts, scholarships and installment arrangements.
- Parents receive fee and payment status notifications.

Financial integrity:
- A payment submission is not proof of settlement.
- Never mark a payment paid solely because a parent entered a reference or uploaded a receipt.
- Payment allocations must not exceed the verified amount or the fee balance.
- Reversals must be append-only/audited; do not erase financial history.
- Platform subscription payments are separate from school-collected student fees.

Implementation note: current fees/payments pages create and list administrative records only. Parent billing, receipt file delivery, verification actions, payment allocation, receipt generation, balances, reconciliation and full-paid registers are not implemented in v1.12.0.

## 11. Admissions and communication

Confirmed:
- Prospective parents can apply online.
- Authorized admissions staff review, approve or reject applications.
- Accepted applications can be converted into student records without retyping.
- On acceptance, the family receives account activation instructions.
- Announcements can target the whole school or selected classes/roles/individuals.
- Announcements appear in dashboards and may be sent by email.
- Private parent-teacher messaging is not required at this stage.

## 12. Additional school modules

Confirmed roadmap:
- Library: catalogue, lending, returns, overdue tracking and optional fines.
- Inventory: stock, school assets, supplies, damage and reorder thresholds.
- Transport: vehicles, routes, drivers and assigned students.
- Expenses: expenditure, evidence and approval.
- Graduation and promotion workflows.
- School media and event content.
- Financial reports: income, expenses, collections and balances.
- Gate management: arrival/departure records and authorized pickup persons.
- Staff payroll and leave.
- Optional public school website builder.
- CBT examinations.
- Teacher schemes of work and lesson planning.

Implementation note: v1.12.0 adds record-register pages for gate management, leave, payroll, school website settings, schemes of work, lesson plans and CBT examination setup. These are not full operational subsystems yet; calculations, approvals, notifications, publishing, scheduling and related integrations remain pending.

## 13. Dashboards and platform administration

Confirmed:
- Each role has a distinct dashboard and only necessary pages.
- School dashboard should summarize students, teachers, parents, attendance, fees, pending receipts, academic performance and upcoming activities.
- Platform Admin can view registered schools, subscription status, activity and platform statistics.
- Platform Admin can suspend/reactivate a school while preserving records.
- Important actions are recorded in audit logs.

## 14. Security, privacy and experience

Confirmed:
- Password change/recovery and session controls.
- Confirmation for sensitive actions such as result publication, payment approval/reversal and destructive operations.
- Notifications for admissions, account creation, payments and important school events.
- Responsive mobile/tablet/desktop interface.
- Print and PDF output for appropriate records.
- Tenant isolation must be tested using at least two independent schools and users.
- No public browser access to private School ID index or service-account credentials.

## 15. Platform subscription and payment plan

The product owner wants to discuss SCHOOL X subscription pricing and payment plans only after core school functionality has been reviewed and implemented. Existing provisional tier assumptions are not final and must be revisited separately.

## 16. Release 1.12.0 implementation status

Included in this package:
- Existing email/School ID login foundation retained.
- Existing school workspace, school setup, student, class/course and teacher directory code retained.
- Shared module forms now support select controls and multiline fields.
- Fee and payment record forms include term, assignment scope and allocation-reference fields, but not the actual billing/verification workflow.
- Added school-scoped record modules: schemes of work, lesson plans, CBT examination bank, gate management, staff leave, payroll register and school website settings.
- Worker module allowlists and role allowlists updated for those modules.
- Release/deployment documentation updated.

Not included as complete functionality:
- Trusted teacher/parent/student Firebase account provisioning and email delivery.
- Parent/student portal APIs and parent-child linking.
- Fine-grained configurable page/action permission builder.
- Fee assignment engine and parent billing portal.
- Receipt upload, verification/rejection, payment allocation, receipt PDF and financial reconciliation.
- CBT delivery/auto-marking.
- Report-card calculations, approval, signature capture and PDF snapshots.
- Full payroll calculation/payment and leave approval.
- Gate notifications and authorized pickup identity verification.
- Website publishing/hosting.
- Full cross-tenant penetration testing or live production integration tests.

A module form is not evidence that the workflow behind it is complete. Deploy and validate each workflow before production use.
