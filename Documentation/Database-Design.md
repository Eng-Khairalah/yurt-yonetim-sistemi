# Yurt Yönetim Sistemi — Database Design

## Scope
The database supports student registration, building/room/bed inventory, room assignment history, dormitory fees and payments, leave requests, entry/exit records, staff and application access roles, student departure, and audit history.

## Main entities

| Entity | Responsibility |
|---|---|
| Buildings | Dormitory buildings |
| Rooms | Rooms belonging to buildings |
| Beds | Assignable beds in rooms |
| Students | Student identity and current status |
| RoomAssignments | Historical and active student-to-bed assignments |
| FeeCharges | Fees charged to students |
| Payments | Payments received from students |
| PaymentAllocations | Amounts of payments allocated to fee charges |
| LeaveRequests | Student leave requests and review outcomes |
| EntryExitLogs | Student entry and exit events |
| Staff | Dormitory employees |
| StaffJobRoles | Operational staff job types |
| StaffRoleAssignments | Time-bounded staff job assignments |
| Users | Application login accounts |
| AppRoles | Application authorization roles |
| UserRoles | Time-bounded user-role assignments |
| Departures | Completed student departure records |
| AuditLogs | Change history |

## Relationship overview
- Buildings 1:N Rooms; Rooms 1:N Beds.
- Students 1:N RoomAssignments; Beds 1:N RoomAssignments over time.
- Students 1:N FeeCharges, Payments, LeaveRequests and EntryExitLogs.
- Payments and FeeCharges are related M:N through PaymentAllocations.
- Staff and StaffJobRoles are related M:N through StaffRoleAssignments.
- Users and AppRoles are related M:N through UserRoles.
- A User may optionally be linked to one Staff record.
- A Student may have at most one Departure record.
- AuditLogs optionally reference the user responsible for a change.

## Important business rules
1. A room's capacity is derived from its Beds; no duplicated capacity value is stored.
2. `RoomAssignments.EndDate IS NULL` identifies an active assignment.
3. Filtered unique indexes allow at most one active bed assignment per student and one active student per bed.
4. Assignment periods use the half-open interval `[StartDate, EndDate)`: start is inclusive and end is exclusive. An assignment may end on the same date another begins.
5. Zero-length intervals (`StartDate = EndDate`) occupy no time. Full overlap validation must be implemented in transactional procedures, not only by the active-assignment indexes.
6. Only students whose status is `Active` may receive new assignments. Inactive beds and rooms must not be assigned.
7. A payment allocation must connect a payment and charge belonging to the same student. Composite foreign keys enforce this relationship.
8. Allocation amounts must not exceed the remaining payment amount or charge balance. This requires transactional validation and locking in a stored procedure.
9. Settlement status is calculated from allocations. `FeeCharges.ChargeStatus` is administrative (`Open` / `Cancelled`) and is not the settlement status.
10. Allocated financial records must not be deleted to cancel a charge. An auditable reversal/adjustment workflow is required.
11. Entry/exit event sequencing, room assignment overlap, and departure must be controlled by transactional procedures.
12. Departure is one atomic operation: create the departure record, close the active room assignment at the departure date, and set the student status to `Departed`.
13. All UTC timestamps use `SYSUTCDATETIME()` defaults.
14. User passwords must be securely hashed by the application; plaintext passwords must never be stored.

## Normalization and derived data
The schema separates buildings, rooms and beds; students and assignments; charges, payments and allocations; and staff/job roles. Derived facts such as room capacity and charge settlement are not stored redundantly. This supports a normalized design and reduces update anomalies.

## Remaining workflow implementation
The following are intentionally deferred to the stored-procedure/trigger phase:
- Concurrency-safe assignment overlap checks using transactions and appropriate locks.
- Atomic room change and student departure.
- Payment allocation limit validation.
- Entry/exit sequence validation.
- Audit trigger implementation and actor propagation through SQL session context.
